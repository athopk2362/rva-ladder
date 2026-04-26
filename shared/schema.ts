import { pgTable, text, serial, integer, boolean, timestamp, jsonb, date, pgEnum } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users, type User } from "./models/auth";

export * from "./models/auth";

// Enums
export const handednessEnum = pgEnum('handedness', ['right', 'left']);
export const backhandEnum = pgEnum('backhand', ['1h', '2h']);
export const matchPreferenceEnum = pgEnum('match_preference', ['pro_set', 'two_set']);
export const matchStatusEnum = pgEnum('match_status', ['pending', 'scheduled', 'completed', 'forfeit', 'cancelled']);

// Profiles table
export const profiles = pgTable("profiles", {
  id: serial("id").primaryKey(),
  userId: text("user_id").references(() => users.id),
  playerName: text("player_name"),
  bio: text("bio"),
  handedness: handednessEnum("handedness"),
  backhand: backhandEnum("backhand"),
  matchPreference: matchPreferenceEnum("match_preference").default('pro_set'),
  preferredCourt: text("preferred_court"),
  preferredCourtOther: text("preferred_court_other"),
  rank: integer("rank"),
  phoneNumber: text("phone_number"),
  utrRating: text("utr_rating"),
  isActive: boolean("is_active").default(true),
  grantAdminOnClaim: boolean("grant_admin_on_claim").notNull().default(false),
});

// Matches table
export const matches = pgTable("matches", {
  id: serial("id").primaryKey(),
  player1Id: text("player1_id").notNull().references(() => users.id),
  player2Id: text("player2_id").notNull().references(() => users.id),
  winnerId: text("winner_id").references(() => users.id),
  date: timestamp("date").notNull(),
  location: text("location"),
  status: matchStatusEnum("status").default('pending'),
  score: jsonb("score").$type<{
    sets: { p1: number, p2: number }[];
    tiebreak?: { p1: number, p2: number };
    format: 'pro_set' | 'two_set';
  }>(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Availability table
export const availabilities = pgTable("availabilities", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  date: date("date").notNull(),
  isAvailable: boolean("is_available").default(true),
});

// Messages table
export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  fromUserId: text("from_user_id").notNull().references(() => users.id),
  toUserId: text("to_user_id").references(() => users.id),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  isRead: boolean("is_read").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Access codes table
export const accessCodes = pgTable("access_codes", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  email: text("email"),
  profileId: integer("profile_id").references(() => profiles.id),
  usedBy: text("used_by").references(() => users.id),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow(),
  isActive: boolean("is_active").default(true),
});

// Relations
export const profilesRelations = relations(profiles, ({ one }) => ({
  user: one(users, {
    fields: [profiles.userId],
    references: [users.id],
  }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [users.id],
    references: [profiles.userId],
  }),
  matchesAsPlayer1: many(matches, { relationName: "player1" }),
  matchesAsPlayer2: many(matches, { relationName: "player2" }),
  availabilities: many(availabilities),
}));

export const matchesRelations = relations(matches, ({ one }) => ({
  player1: one(users, {
    fields: [matches.player1Id],
    references: [users.id],
    relationName: "player1",
  }),
  player2: one(users, {
    fields: [matches.player2Id],
    references: [users.id],
    relationName: "player2",
  }),
  winner: one(users, {
    fields: [matches.winnerId],
    references: [users.id],
  }),
}));

export const availabilitiesRelations = relations(availabilities, ({ one }) => ({
  user: one(users, {
    fields: [availabilities.userId],
    references: [users.id],
  }),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  from: one(users, {
    fields: [messages.fromUserId],
    references: [users.id],
    relationName: "sentMessages",
  }),
  to: one(users, {
    fields: [messages.toUserId],
    references: [users.id],
    relationName: "receivedMessages",
  }),
}));

// Schemas
export const insertProfileSchema = createInsertSchema(profiles).omit({ id: true, userId: true, rank: true });
export const insertMatchSchema = createInsertSchema(matches).omit({ id: true, createdAt: true });
export const insertAvailabilitySchema = createInsertSchema(availabilities).omit({ id: true, userId: true });
export const insertAccessCodeSchema = createInsertSchema(accessCodes).omit({ id: true, usedBy: true, usedAt: true, createdAt: true });
export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true, isRead: true });

// Types
export type Profile = typeof profiles.$inferSelect;
export type InsertProfile = z.infer<typeof insertProfileSchema>;
export type Match = typeof matches.$inferSelect;
export type InsertMatch = z.infer<typeof insertMatchSchema>;
export type Availability = typeof availabilities.$inferSelect;
export type InsertAvailability = z.infer<typeof insertAvailabilitySchema>;
export type AccessCode = typeof accessCodes.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;

export type MessageWithSender = Message & { from: User };

export type UserWithProfile = User & { profile?: Profile; isUnclaimed?: boolean };
export type MatchWithPlayers = Match & { 
  player1: User & { profile?: Profile }, 
  player2: User & { profile?: Profile },
  winner?: User 
};

// API Types
export type UpdateProfileRequest = Partial<InsertProfile>;
export type CreateMatchRequest = Omit<InsertMatch, 'winnerId' | 'score' | 'status'>;
export type UpdateMatchScoreRequest = {
  score: Match['score'];
  winnerId: string;
  status: 'completed';
};
