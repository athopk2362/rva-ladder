import "dotenv/config";
import { db } from "./db";
import { users, profiles } from "@shared/schema";
import crypto from "crypto";

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

const players = [
  { firstName: "Tim",    lastName: "Anderson",  utr: "4.2", handedness: "right", backhand: "2h" },
  { firstName: "Tom",    lastName: "Bradley",   utr: "3.8", handedness: "right", backhand: "1h" },
  { firstName: "Rachel", lastName: "Carter",    utr: "4.5", handedness: "right", backhand: "2h" },
  { firstName: "Albert", lastName: "Davis",     utr: "5.1", handedness: "right", backhand: "1h" },
  { firstName: "Steve",  lastName: "Evans",     utr: "3.5", handedness: "left",  backhand: "2h" },
  { firstName: "Steve",  lastName: "Foster",    utr: "4.0", handedness: "right", backhand: "2h" },
  { firstName: "Alan",   lastName: "Garcia",    utr: "4.8", handedness: "right", backhand: "1h" },
  { firstName: "Margo",  lastName: "Harris",    utr: "3.9", handedness: "right", backhand: "2h" },
  { firstName: "Jen",    lastName: "Irving",    utr: "4.3", handedness: "left",  backhand: "2h" },
  { firstName: "Toni",   lastName: "Johnson",   utr: "4.6", handedness: "right", backhand: "1h" },
];

async function seed() {
  console.log("Seeding players...");

  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const username = `${p.firstName.toLowerCase()}${p.lastName.toLowerCase()}`;
    const id = crypto.randomUUID();

    await db.insert(users).values({
      id,
      username,
      password: hashPassword("password123"),
      email: `${username}@rvaladder.com`,
      firstName: p.firstName,
      lastName: p.lastName,
    }).onConflictDoNothing();

    await db.insert(profiles).values({
      userId: id,
      utrRating: p.utr,
      handedness: p.handedness as any,
      backhand: p.backhand as any,
      matchPreference: "pro_set",
      rank: i + 1,
      isActive: true,
      bio: `${p.firstName} is a competitive tennis player based in Richmond, VA.`,
    }).onConflictDoNothing();

    console.log(`Added ${p.firstName} ${p.lastName} (rank ${i + 1})`);
  }

  console.log("Done!");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});