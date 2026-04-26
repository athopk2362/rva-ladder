import {
  users, profiles, matches, availabilities, accessCodes, messages,
  type User, type Profile, type Match, type Availability, type AccessCode, type Message, type MessageWithSender,
  type InsertProfile, type InsertMatch, type InsertAvailability, type InsertMessage,
  type UpdateProfileRequest, type CreateMatchRequest, type UpdateMatchScoreRequest,
  type UserWithProfile, type MatchWithPlayers
} from "@shared/schema";
import { db } from "./db";
import { eq, and, or, desc, asc, gte, lte, isNull } from "drizzle-orm";
import bcrypt from "bcryptjs";

// Bcrypt cost factor used for hashing access codes. Matches the password
// hashing factor in localAuth.ts.
const ACCESS_CODE_BCRYPT_COST = 12;

// Heuristic: bcrypt hashes always start with $2 (e.g. "$2a$", "$2b$"). Older
// rows may still contain plaintext access codes; we treat anything not
// starting with "$2" as plaintext and bcrypt.compare-equivalent it directly.
function isBcryptHash(value: string): boolean {
  return typeof value === "string" && value.startsWith("$2");
}

export interface IStorage {
  // Profiles / Users
  getUser(id: string): Promise<User | undefined>;
  getProfile(userId: string): Promise<Profile | undefined>;
  getUserWithProfile(userId: string): Promise<UserWithProfile | undefined>;
  getAllUsersWithProfiles(): Promise<UserWithProfile[]>;
  createProfile(profile: InsertProfile & { userId: string }): Promise<Profile>;
  updateProfile(userId: string, profile: UpdateProfileRequest): Promise<Profile>;
  
  // Ladder
  getLadder(): Promise<UserWithProfile[]>;
  updateLadderPosition(winnerId: string, loserId: string, challengerId: string): Promise<void>;
  
  // Matches
  getMatches(userId?: string): Promise<MatchWithPlayers[]>;
  getMatch(id: number): Promise<MatchWithPlayers | undefined>;
  createMatch(match: InsertMatch): Promise<Match>;
  updateMatch(id: number, match: Partial<Match>): Promise<Match>;
  
  // Availability
  getAvailability(userId?: string, startDate?: string, endDate?: string): Promise<Availability[]>;
  createAvailability(availability: InsertAvailability & { userId: string }): Promise<Availability>;
  deleteAvailability(id: number, userId: string): Promise<void>;

  // Access Codes
  verifyAccessCode(code: string): Promise<AccessCode | null>;
  createAccessCode(code: string, email?: string): Promise<AccessCode>;
  claimAccessCode(code: string, userId: string): Promise<{ success: boolean; profileId?: number; message?: string }>;
  listAccessCodes(): Promise<AccessCode[]>;

  // Messages
  createMessage(msg: InsertMessage): Promise<Message>;
  getMessagesForUser(userId: string): Promise<MessageWithSender[]>;
  markMessageRead(id: number, userId: string): Promise<void>;
  getAdminSentMessages(fromUserId: string): Promise<MessageWithSender[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getProfile(userId: string): Promise<Profile | undefined> {
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
    return profile;
  }

  async getUserWithProfile(userId: string): Promise<UserWithProfile | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    if (!user) return undefined;
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
    return { ...user, profile };
  }

  async getAllUsersWithProfiles(): Promise<UserWithProfile[]> {
    const allUsers = await db.select().from(users);
    const allProfiles = await db.select().from(profiles);
    
    return allUsers.map(user => ({
      ...user,
      profile: allProfiles.find(p => p.userId === user.id)
    }));
  }

  async createProfile(profile: InsertProfile & { userId: string }): Promise<Profile> {
    const [maxRankResult] = await db.select({ rank: profiles.rank }).from(profiles).orderBy(desc(profiles.rank)).limit(1);
    const newRank = (maxRankResult?.rank || 0) + 1;
    const [newProfile] = await db.insert(profiles).values({ ...profile, rank: newRank }).returning();
    return newProfile;
  }

  async updateProfile(userId: string, update: UpdateProfileRequest): Promise<Profile> {
    const [updated] = await db.update(profiles)
      .set(update)
      .where(eq(profiles.userId, userId))
      .returning();
    return updated;
  }

  async getLadder(): Promise<UserWithProfile[]> {
    // Return all active profiles (both claimed and unclaimed) sorted by rank.
    // Claimed profiles are joined with their user. Unclaimed profiles get a
    // synthetic user-like entry with the playerName as firstName.
    const allProfiles = await db.select().from(profiles)
      .where(eq(profiles.isActive, true))
      .orderBy(asc(profiles.rank));

    const allUsers = await db.select().from(users);
    const usersById = new Map(allUsers.map(u => [u.id, u]));

    return allProfiles
      .filter(p => p.rank != null)
      .map(profile => {
        if (profile.userId) {
          const user = usersById.get(profile.userId);
          if (user) {
            // Placeholder users (lazily created when admin records a match for
            // an unclaimed slot) should still display as "unclaimed" on the
            // ladder. We return the real user id so challenge / record APIs
            // can reference them, but override the displayed firstName and
            // flag them as unclaimed.
            if ((user as any).isPlaceholder) {
              return {
                ...user,
                firstName: profile.playerName ?? user.firstName ?? `Player ${profile.rank}`,
                lastName: null,
                profile,
                isUnclaimed: true,
              } as unknown as UserWithProfile;
            }
            return { ...user, profile, isUnclaimed: false } as UserWithProfile;
          }
        }
        // Fully unclaimed profile (no user at all) - synthetic entry
        return {
          id: `unclaimed-${profile.id}`,
          username: null,
          password: null,
          email: null,
          firstName: profile.playerName ?? `Player ${profile.rank}`,
          lastName: null,
          profileImageUrl: null,
          googleId: null,
          isAdmin: false,
          isPlaceholder: false,
          createdAt: null,
          updatedAt: null,
          profile,
          isUnclaimed: true,
        } as unknown as UserWithProfile;
      });
  }

  async updateLadderPosition(winnerId: string, loserId: string, challengerId: string): Promise<void> {
    const winnerProfile = await this.getProfile(winnerId);
    const loserProfile = await this.getProfile(loserId);

    if (!winnerProfile?.rank || !loserProfile?.rank) return;

    const winnerRank = winnerProfile.rank;
    const loserRank = loserProfile.rank;
    const isWinnerTheChallenger = winnerId === challengerId;

    // Case 1: Challenger won and was challenging ABOVE (their rank > target rank = worse position, like 16 challenging 14)
    if (isWinnerTheChallenger && winnerRank > loserRank) {
      // Winner moves up to loser's rank. Everyone between shifts down by 1.
      const targetRank = loserRank;
      const startShiftRank = loserRank;
      const endShiftRank = winnerRank - 1;

      const affectedProfiles = await db.select()
        .from(profiles)
        .where(and(gte(profiles.rank, startShiftRank), lte(profiles.rank, endShiftRank)));

      await db.update(profiles).set({ rank: targetRank }).where(eq(profiles.userId, winnerId));

      for (const p of affectedProfiles) {
        if (p.userId !== winnerId) {
          await db.update(profiles).set({ rank: p.rank! + 1 }).where(eq(profiles.id, p.id));
        }
      }
      return;
    }

    // Case 2: Challenger won but was challenging BELOW (their rank < target rank = better position, like 1 challenging 2)
    // This is a "free game" - no ladder change
    if (isWinnerTheChallenger && winnerRank < loserRank) {
      return; // No rank change
    }

    // Case 3: Challenged player won and was challenged from ABOVE (challenger had better rank)
    // Example: P1 challenges P2, P2 wins = no change (P1 already has better rank, they keep it)
    if (!isWinnerTheChallenger && loserRank < winnerRank) {
      // Loser (challenger) had better rank, winner (challenged) had worse rank
      // Challenger tried to challenge someone below them and lost → they swap ranks
      const challengerRank = loserRank; // loser was the challenger
      const challengedRank = winnerRank; // winner was the challenged
      // Swap: winner moves up to challenger's rank, loser moves down to challenged's rank
      await db.update(profiles).set({ rank: challengerRank }).where(eq(profiles.userId, winnerId));
      await db.update(profiles).set({ rank: challengedRank }).where(eq(profiles.userId, loserId));
      return;
    }

    // Case 4: Challenged player won and was challenged from BELOW (challenger had worse rank)
    // Example: P16 challenges P14, P14 wins = no rank change (P14 defends their position)
    if (!isWinnerTheChallenger && loserRank > winnerRank) {
      return; // No rank change
    }
  }

  async getMatches(userId?: string): Promise<MatchWithPlayers[]> {
    let baseQuery = db.select().from(matches);
    
    let matchedMatches;
    if (userId) {
      matchedMatches = await db.select().from(matches)
        .where(or(eq(matches.player1Id, userId), eq(matches.player2Id, userId)))
        .orderBy(desc(matches.date));
    } else {
      matchedMatches = await db.select().from(matches).orderBy(desc(matches.date));
    }
    
    const results: MatchWithPlayers[] = [];
    for (const m of matchedMatches) {
      const p1 = await this.getUserWithProfile(m.player1Id);
      const p2 = await this.getUserWithProfile(m.player2Id);
      const winner = m.winnerId ? await this.getUser(m.winnerId) : undefined;
      
      if (p1 && p2) {
        results.push({ ...m, player1: p1, player2: p2, winner });
      }
    }
    return results;
  }

  async getMatch(id: number): Promise<MatchWithPlayers | undefined> {
    const [m] = await db.select().from(matches).where(eq(matches.id, id));
    if (!m) return undefined;
    
    const p1 = await this.getUserWithProfile(m.player1Id);
    const p2 = await this.getUserWithProfile(m.player2Id);
    const winner = m.winnerId ? await this.getUser(m.winnerId) : undefined;

    if (p1 && p2) {
      return { ...m, player1: p1, player2: p2, winner };
    }
    return undefined;
  }

  async createMatch(match: InsertMatch): Promise<Match> {
    const [newMatch] = await db.insert(matches).values(match).returning();
    return newMatch;
  }

  /**
   * Resolves a "ladder ref" (either a real user id or the synthetic
   * `unclaimed-<profileId>` string returned by getLadder()) to a real user id
   * that can be stored in the matches table. If the ref is for an unclaimed
   * profile, a placeholder user is created lazily and linked to that profile.
   */
  async resolveLadderRef(ref: string): Promise<string> {
    if (!ref.startsWith("unclaimed-")) {
      // Assume it's already a real user id
      return ref;
    }
    const profileId = parseInt(ref.slice("unclaimed-".length), 10);
    if (!profileId || Number.isNaN(profileId)) {
      throw new Error(`Invalid ladder ref: ${ref}`);
    }
    const [profile] = await db.select().from(profiles).where(eq(profiles.id, profileId));
    if (!profile) throw new Error(`Profile ${profileId} not found`);

    // If already linked (e.g. to a placeholder from a previous admin-recorded
    // match), reuse that user.
    if (profile.userId) return profile.userId;

    // Create a placeholder user and link it.
    const playerName = profile.playerName ?? `Player ${profile.rank}`;
    const [newUser] = await db.insert(users).values({
      firstName: playerName,
      isPlaceholder: true,
    }).returning();
    await db.update(profiles).set({ userId: newUser.id }).where(eq(profiles.id, profileId));
    return newUser.id;
  }

  async updateMatch(id: number, match: Partial<Match>): Promise<Match> {
    const [updated] = await db.update(matches)
      .set(match)
      .where(eq(matches.id, id))
      .returning();
    return updated;
  }

  async getAvailability(userId?: string, startDate?: string, endDate?: string): Promise<Availability[]> {
    let conditions: any[] = [];
    if (userId) conditions.push(eq(availabilities.userId, userId));
    if (startDate) conditions.push(gte(availabilities.date, startDate));
    if (endDate) conditions.push(lte(availabilities.date, endDate));
    
    if (!startDate && !endDate) {
      conditions.push(gte(availabilities.date, new Date().toISOString().split('T')[0]));
    }

    const result = await db.select().from(availabilities)
      .where(and(...conditions))
      .orderBy(asc(availabilities.date));
      
    return result;
  }

  async createAvailability(availability: InsertAvailability & { userId: string }): Promise<Availability> {
    // Return existing record if one already exists for this user+date to avoid duplicates
    const [existing] = await db.select().from(availabilities)
      .where(and(eq(availabilities.userId, availability.userId), eq(availabilities.date, availability.date as string)));
    if (existing) return existing;
    const [newAvail] = await db.insert(availabilities).values(availability).returning();
    return newAvail;
  }

  async deleteAvailability(id: number, userId: string): Promise<void> {
    // Scope by userId so users can only delete their own availability rows.
    await db.delete(availabilities).where(
      and(eq(availabilities.id, id), eq(availabilities.userId, userId))
    );
  }

  async verifyAccessCode(code: string): Promise<AccessCode | null> {
    const submitted = code.toUpperCase().trim();
    // Codes are stored bcrypt-hashed (with a transparent fallback for any
    // legacy plaintext rows from before the rotation). Bcrypt salts mean we
    // can't query by hash directly; we scan only the active unused rows
    // (handful of rows in practice) and compare each.
    const candidates = await db.select().from(accessCodes)
      .where(and(
        eq(accessCodes.isActive, true),
        isNull(accessCodes.usedBy)
      ));
    for (const candidate of candidates) {
      const ok = isBcryptHash(candidate.code)
        ? await bcrypt.compare(submitted, candidate.code)
        : candidate.code === submitted;
      if (ok) return candidate;
    }
    return null;
  }

  async createAccessCode(code: string, email?: string): Promise<AccessCode> {
    const normalized = code.toUpperCase().trim();
    const hashed = await bcrypt.hash(normalized, ACCESS_CODE_BCRYPT_COST);
    const [newCode] = await db.insert(accessCodes)
      .values({ code: hashed, email, isActive: true })
      .returning();
    return newCode;
  }

  async claimAccessCode(code: string, userId: string): Promise<{ success: boolean; profileId?: number; message?: string }> {
    const found = await this.verifyAccessCode(code);
    if (!found) return { success: false, message: "Invalid or already used code" };

    // If this code is linked to a profile, claim the profile for this user
    if (found.profileId) {
      // Check the user doesn't already have a profile
      const existingProfile = await this.getProfile(userId);
      if (existingProfile) {
        return { success: false, message: "You have already claimed a ladder position" };
      }

      // Check the profile is still unclaimed. A placeholder user counts as
      // unclaimed — it exists only to satisfy FK constraints when admins
      // recorded matches for the slot before it was claimed. We merge it
      // into the claiming user.
      const [targetProfile] = await db.select().from(profiles).where(eq(profiles.id, found.profileId));
      if (!targetProfile) return { success: false, message: "Profile not found" };

      if (targetProfile.userId) {
        const [currentUser] = await db.select().from(users).where(eq(users.id, targetProfile.userId));
        if (!currentUser?.isPlaceholder) {
          return { success: false, message: "This ladder position has already been claimed" };
        }
        // Merge: reassign any matches / availabilities referencing the
        // placeholder to the claiming user, then delete the placeholder.
        const placeholderId = currentUser.id;
        await db.update(matches).set({ player1Id: userId }).where(eq(matches.player1Id, placeholderId));
        await db.update(matches).set({ player2Id: userId }).where(eq(matches.player2Id, placeholderId));
        await db.update(matches).set({ winnerId: userId }).where(eq(matches.winnerId, placeholderId));
        await db.update(availabilities).set({ userId }).where(eq(availabilities.userId, placeholderId));
        // Unlink profile from placeholder before delete so FK doesn't bite.
        await db.update(profiles).set({ userId: null }).where(eq(profiles.id, found.profileId));
        await db.delete(users).where(eq(users.id, placeholderId));
      }

      // Link the profile to this user
      await db.update(profiles)
        .set({ userId })
        .where(eq(profiles.id, found.profileId));

      // Auto-promote to admin if the profile was flagged for it, then clear
      // the flag so it doesn't fire again on a future reclaim.
      if (targetProfile.grantAdminOnClaim) {
        await db.update(users).set({ isAdmin: true }).where(eq(users.id, userId));
        await db.update(profiles)
          .set({ grantAdminOnClaim: false })
          .where(eq(profiles.id, found.profileId));
      }
    }

    // Mark the code as used
    await db.update(accessCodes)
      .set({ usedBy: userId, usedAt: new Date() })
      .where(eq(accessCodes.id, found.id));

    return { success: true, profileId: found.profileId ?? undefined };
  }

  async listAccessCodes(): Promise<AccessCode[]> {
    return db.select().from(accessCodes).orderBy(desc(accessCodes.createdAt));
  }

  async createMessage(msg: InsertMessage): Promise<Message> {
    const [newMsg] = await db.insert(messages).values(msg).returning();
    return newMsg;
  }

  async getMessagesForUser(userId: string): Promise<MessageWithSender[]> {
    const userMessages = await db.select().from(messages)
      .where(or(eq(messages.toUserId, userId), isNull(messages.toUserId)))
      .orderBy(desc(messages.createdAt));

    const results: MessageWithSender[] = [];
    for (const msg of userMessages) {
      const [sender] = await db.select().from(users).where(eq(users.id, msg.fromUserId));
      if (sender) {
        results.push({ ...msg, from: sender });
      }
    }
    return results;
  }

  async markMessageRead(id: number, userId: string): Promise<void> {
    const [msg] = await db.select().from(messages).where(eq(messages.id, id));
    if (msg && (msg.toUserId === userId || msg.toUserId === null)) {
      await db.update(messages).set({ isRead: true }).where(eq(messages.id, id));
    }
  }

  async getAdminSentMessages(fromUserId: string): Promise<MessageWithSender[]> {
    const sentMessages = await db.select().from(messages)
      .where(eq(messages.fromUserId, fromUserId))
      .orderBy(desc(messages.createdAt));

    const [sender] = await db.select().from(users).where(eq(users.id, fromUserId));
    if (!sender) return [];
    return sentMessages.map(msg => ({ ...msg, from: sender }));
  }
}

export const storage = new DatabaseStorage();
