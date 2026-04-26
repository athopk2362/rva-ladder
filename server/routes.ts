import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { setupAuth, isAuthenticated, isAdmin } from "./replit_integrations/auth/localAuth";
import { users } from "@shared/schema";
import { eq } from "drizzle-orm";
import { db } from "./db";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await setupAuth(app);

app.get("/api/auth/user", (req, res) => {
  if (req.isAuthenticated()) {
    res.json(req.user);
  } else {
    res.status(401).json({ message: "Unauthorized" });
  }
});

  // Update the logged-in user's first/last name
  app.patch("/api/user", isAuthenticated, async (req, res) => {
    const userId = (req.user as any).id;
    const { firstName, lastName } = req.body;
    const updateData: Record<string, string> = {};
    if (typeof firstName === "string") updateData.firstName = firstName.trim();
    if (typeof lastName === "string") updateData.lastName = lastName.trim();
    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: "No fields to update" });
    }
    const [updated] = await db.update(users).set(updateData).where(eq(users.id, userId)).returning();
    res.json(updated);
  });

  const requireAuth = isAuthenticated;

  // --- Access Codes ---
  app.post("/api/verify-code", async (req, res) => {
    const { code } = req.body;
    if (!code) return res.status(400).json({ message: "Code is required" });

    const found = await storage.verifyAccessCode(code);
    if (!found) {
      return res.status(400).json({ message: "Invalid or already used access code. Please check with your league administrator." });
    }

    // Store verified code in session so it can be claimed after login
    (req.session as any).pendingCode = found.code;
    res.json({ success: true, message: "Code verified! You can now sign in." });
  });

  app.post("/api/claim-code", requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    // Accept code from request body OR pending session code (legacy flow)
    const code = req.body?.code || (req.session as any).pendingCode;

    if (!code) {
      return res.status(400).json({ success: false, message: "No code provided" });
    }

    const result = await storage.claimAccessCode(code, userId);
    if (result.success) {
      (req.session as any).pendingCode = null;
    }
    res.json(result);
  });

  // Returns whether the current user has claimed a ladder profile
  app.get("/api/onboarding/status", requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    const profile = await storage.getProfile(userId);
    res.json({
      hasProfile: !!profile,
      profile: profile ?? null,
    });
  });

  app.get("/api/check-access", async (req, res) => {
    const user = req.user as any;
    const pendingCode = (req.session as any).pendingCode;
    const codeVerified = (req.session as any).codeVerified;

    res.json({
      hasAccess: !!user || !!pendingCode || !!codeVerified,
      isLoggedIn: !!user,
    });
  });

  // Admin: create access codes
  app.post("/api/admin/access-codes", isAdmin, async (req, res) => {
    const { code, email } = req.body;
    if (!code) return res.status(400).json({ message: "Code is required" });
    try {
      const newCode = await storage.createAccessCode(code, email);
      res.status(201).json(newCode);
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Failed to create code" });
    }
  });

  app.get("/api/admin/access-codes", isAdmin, async (req, res) => {
    const codes = await storage.listAccessCodes();
    res.json(codes);
  });

  // --- Public stats (unauthenticated) ---
  // Returns only the active ladder size, used by the unauthenticated landing
  // page. No PII; safe to expose without auth.
  app.get("/api/stats/public", async (_req, res) => {
    const ladder = await storage.getLadder();
    res.json({ playerCount: ladder.length });
  });

  // --- Profiles ---
  app.get(api.profiles.list.path, requireAuth, async (req, res) => {
    const ladder = await storage.getLadder();
    res.json(ladder);
  });

  app.get(api.profiles.get.path, requireAuth, async (req, res) => {
    const userId = req.params.id === 'me' && req.user ? (req.user as any).id : req.params.id;
    const profile = await storage.getUserWithProfile(userId);
    if (!profile) return res.status(404).json({ message: "Profile not found" });
    res.json(profile);
  });

  app.put(api.profiles.update.path, requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    try {
      const input = api.profiles.update.input.parse(req.body);
      const existing = await storage.getProfile(userId);
      let profile;
      if (existing) {
        profile = await storage.updateProfile(userId, input);
      } else {
        profile = await storage.createProfile({ ...input, userId } as any);
      }
      res.json(profile);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      throw err;
    }
  });

  app.post(api.profiles.create.path, requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    try {
      const input = api.profiles.create.input.parse(req.body);
      const existing = await storage.getProfile(userId);
      if (existing) {
        return res.status(400).json({ message: "Profile already exists" });
      }
      const profile = await storage.createProfile({ ...input, userId } as any);
      res.status(201).json(profile);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      throw err;
    }
  });

  // --- Matches ---
  app.get(api.matches.list.path, requireAuth, async (req, res) => {
    const userId = req.query.userId as string;
    const matchList = await storage.getMatches(userId);
    res.json(matchList);
  });

  app.get(api.matches.get.path, requireAuth, async (req, res) => {
    const match = await storage.getMatch(parseInt(req.params.id as string));
    if (!match) return res.status(404).json({ message: "Match not found" });
    res.json(match);
  });

  app.post(api.matches.create.path, requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    try {
      const input = api.matches.create.input.parse({
  ...req.body,
  date: new Date(req.body.date),
});
      const match = await storage.createMatch({
        ...input,
        player1Id: userId,
        date: new Date(input.date as any),
        status: 'pending' as const
      } as any);
      res.status(201).json(match);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      throw err;
    }
  });

  app.put(api.matches.update.path, requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const input = api.matches.update.input.parse(req.body);
      const existing = await storage.getMatch(id);

      if (!existing) return res.status(404).json({ message: "Match not found" });

      // Only the two players in the match (or an admin) may update it.
      const userId = (req.user as any).id;
      const isMatchAdmin = (req.user as any).isAdmin === true;
      if (
        !isMatchAdmin &&
        existing.player1Id !== userId &&
        existing.player2Id !== userId
      ) {
        return res.status(403).json({ message: "You are not a participant in this match" });
      }

      const updated = await storage.updateMatch(id, input);

      // Apply ladder movement when match is completed
      if (input.status === 'completed' && existing.status !== 'completed' && input.winnerId) {
        const loserId = input.winnerId === existing.player1Id ? existing.player2Id : existing.player1Id;
        // player1 is always the challenger
        await storage.updateLadderPosition(input.winnerId, loserId, existing.player1Id);
      }

      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      throw err;
    }
  });

  // Accept a pending challenge (player2 only)
  app.patch('/api/matches/:id/accept', requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    const id = parseInt(req.params.id as string);
    const match = await storage.getMatch(id);
    if (!match) return res.status(404).json({ message: "Match not found" });
    if (match.player2Id !== userId) return res.status(403).json({ message: "Only the challenged player can accept" });
    if (match.status !== 'pending') return res.status(400).json({ message: "Match is not pending" });
    const updated = await storage.updateMatch(id, { status: 'scheduled' });
    res.json(updated);
  });

  // Reject a pending challenge (player2 only)
  app.patch('/api/matches/:id/reject', requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    const id = parseInt(req.params.id as string);
    const match = await storage.getMatch(id);
    if (!match) return res.status(404).json({ message: "Match not found" });
    if (match.player2Id !== userId) return res.status(403).json({ message: "Only the challenged player can reject" });
    if (match.status !== 'pending') return res.status(400).json({ message: "Match is not pending" });
    const updated = await storage.updateMatch(id, { status: 'cancelled' });
    res.json(updated);
  });

  // Propose new date — swaps player1/player2 so the original challenger now needs to respond
  app.patch('/api/matches/:id/reschedule', requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    const id = parseInt(req.params.id as string);
    const match = await storage.getMatch(id);
    if (!match) return res.status(404).json({ message: "Match not found" });
    if (match.player2Id !== userId) return res.status(403).json({ message: "Only the challenged player can propose a new date" });
    if (match.status !== 'pending') return res.status(400).json({ message: "Match is not pending" });
    const { date, location, notes } = req.body;
    if (!date) return res.status(400).json({ message: "Date is required" });
    // Swap player1/player2 so the original challenger (now player2) sees it as incoming
    const updated = await storage.updateMatch(id, {
      date: new Date(date),
      location: location || match.location,
      notes: notes ?? match.notes,
      status: 'pending',
      player1Id: match.player2Id,
      player2Id: match.player1Id,
    });
    res.json(updated);
  });

  // --- Availability ---
  app.get(api.availability.list.path, requireAuth, async (req, res) => {
    const userId = req.query.userId as string;
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const avail = await storage.getAvailability(userId, startDate, endDate);
    res.json(avail);
  });

  app.post(api.availability.create.path, requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    try {
      const input = api.availability.create.input.parse(req.body);
      const avail = await storage.createAvailability({ ...input, userId } as any);
      res.status(201).json(avail);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      throw err;
    }
  });

  app.delete(api.availability.delete.path, requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    await storage.deleteAvailability(parseInt(req.params.id as string), userId);
    res.status(204).send();
  });

  // --- Ladder ---
  // Requires auth — full ladder includes profile fields (email, etc).
  // Use /api/stats/public for the unauthenticated landing-page count.
  app.get(api.ladder.list.path, requireAuth, async (req, res) => {
    const ladder = await storage.getLadder();
    res.json(ladder);
  });

  // --- Admin: Match Management ---
  app.get("/api/admin/matches", isAdmin, async (req, res) => {
    const matchList = await storage.getMatches();
    res.json(matchList);
  });

  // Admin: record a match result for any two ladder players (claimed or unclaimed).
  // Body: {
  //   player1Ref: string,   // real user id OR `unclaimed-<profileId>`
  //   player2Ref: string,   // same
  //   date: string,         // ISO date
  //   location?: string,
  //   status: 'completed' | 'forfeit',
  //   winnerId: 'player1' | 'player2',   // relative ref (resolved after ref resolution)
  //   score: { ...ReportScoreModal score payload },
  //   notes?: string,
  // }
  app.post("/api/admin/matches/record", isAdmin, async (req, res) => {
    try {
      const {
        player1Ref,
        player2Ref,
        date,
        location,
        status,
        winnerSide, // 'p1' | 'p2' — which side of the match won (decoupled from ref strings)
        score,
        notes,
      } = req.body ?? {};

      if (!player1Ref || !player2Ref) {
        return res.status(400).json({ message: "Both players are required" });
      }
      if (player1Ref === player2Ref) {
        return res.status(400).json({ message: "Players must be different" });
      }
      if (!date) return res.status(400).json({ message: "Date is required" });
      if (status !== "completed" && status !== "forfeit") {
        return res.status(400).json({ message: "Status must be 'completed' or 'forfeit'" });
      }
      if (winnerSide !== "p1" && winnerSide !== "p2") {
        return res.status(400).json({ message: "winnerSide must be 'p1' or 'p2'" });
      }

      // Resolve each ref to a real user id (lazily creating placeholder users
      // for unclaimed profiles so the FK in matches is satisfied).
      const player1Id = await storage.resolveLadderRef(player1Ref);
      const player2Id = await storage.resolveLadderRef(player2Ref);

      // Pull both profiles to validate challenge range.
      const p1Profile = await storage.getProfile(player1Id);
      const p2Profile = await storage.getProfile(player2Id);
      if (!p1Profile?.rank || !p2Profile?.rank) {
        return res.status(400).json({ message: "Both players must have a ladder rank" });
      }
      const diff = Math.abs(p1Profile.rank - p2Profile.rank);
      if (diff < 1 || diff > 2) {
        return res.status(400).json({
          message: `Challenge must be within 2 spots above or 1 spot below (rank diff was ${diff})`,
        });
      }

      const winnerId = winnerSide === "p1" ? player1Id : player2Id;

      // Create the match directly in completed/forfeit state. Player 1 is
      // treated as the challenger for ladder-movement purposes (matches the
      // semantics used elsewhere in the codebase).
      const match = await storage.createMatch({
        player1Id,
        player2Id,
        winnerId,
        date: new Date(date),
        location: location ?? null,
        status,
        score: score ?? null,
        notes: notes ?? null,
      } as any);

      // Apply ladder movement for completed matches. Forfeits do not shift the
      // ladder — they only record the result.
      if (status === "completed") {
        const loserId = winnerId === player1Id ? player2Id : player1Id;
        await storage.updateLadderPosition(winnerId, loserId, player1Id);
      }

      res.status(201).json(match);
    } catch (err: any) {
      console.error("Admin record match failed:", err);
      res.status(500).json({ message: err?.message || "Failed to record match" });
    }
  });

  app.put("/api/admin/matches/:id", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const existing = await storage.getMatch(id);
      if (!existing) return res.status(404).json({ message: "Match not found" });

      const { score, winnerId, status, notes } = req.body;
      const updateData: any = {};
      if (score !== undefined) updateData.score = score;
      if (winnerId !== undefined) updateData.winnerId = winnerId;
      if (status !== undefined) updateData.status = status;
      if (notes !== undefined) updateData.notes = notes;

      const updated = await storage.updateMatch(id, updateData);

      // Apply ladder movement when match is newly completed
      if (status === 'completed' && existing.status !== 'completed' && winnerId) {
        const loserId = winnerId === existing.player1Id ? existing.player2Id : existing.player1Id;
        await storage.updateLadderPosition(winnerId, loserId, existing.player1Id);
      }

      res.json(updated);
    } catch (err) {
      res.status(500).json({ message: "Failed to update match" });
    }
  });

  // --- Admin: Messaging ---
  app.post("/api/admin/messages", isAdmin, async (req, res) => {
    const fromUserId = (req.user as any).id;
    const { toUserId, subject, body } = req.body;
    if (!subject || !body) {
      return res.status(400).json({ message: "Subject and body are required" });
    }
    const msg = await storage.createMessage({
      fromUserId,
      toUserId: toUserId || null,
      subject,
      body,
    });
    res.status(201).json(msg);
  });

  app.get("/api/admin/messages", isAdmin, async (req, res) => {
    const fromUserId = (req.user as any).id;
    const sentMessages = await storage.getAdminSentMessages(fromUserId);
    res.json(sentMessages);
  });

  // --- Messages (player-facing) ---
  app.get("/api/messages", requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    const userMessages = await storage.getMessagesForUser(userId);
    res.json(userMessages);
  });

  app.patch("/api/messages/:id/read", requireAuth, async (req, res) => {
    const userId = (req.user as any).id;
    const id = parseInt(req.params.id as string);
    await storage.markMessageRead(id, userId);
    res.json({ success: true });
  });

  return httpServer;
}
