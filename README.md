# RVA Tennis Ladder

_A challenge ladder for a Richmond, VA tennis league._

Players sit in a ranked ladder, challenge opponents within range, report
scores, and watch the ranks shift automatically. Admins can invite new
players with access codes, record matches on behalf of any two players,
and broadcast announcements — all from the browser.

## Live demo

**https://rva-tennis.onrender.com**

Sign in with a league account, or ask a league admin for an access code to
claim your slot.

## Screenshots

<!--
  Drop screenshots into a `docs/` folder and uncomment when ready.
  ![Ladder page](docs/ladder.png)
  ![Match modal](docs/report-score.png)
-->

## Features

- **Ranked challenge ladder** with automatic rank movement when matches complete
- **Challenge range enforcement** — you can only challenge 2 positions above or 1 below
- **Pro Set & Best-of-3 scoring** with set tiebreaks and a 10-point match tiebreaker
- **Match lifecycle** — `pending → scheduled → completed` (plus `cancelled` and `forfeit`)
- **Availability calendar** so players can mark days they can play
- **In-app messaging** for admin → player announcements and DMs
- **Access-code invites** that pre-link a new registration to a specific ladder slot, with optional auto-admin-on-claim
- **Admin match recording** for any two players — including unclaimed slots (via lazily-created placeholder accounts that merge into the real user once they claim)
- **Auth** — local username/password (bcrypt + transparent SHA-256 migration) and Google OAuth

## Tech stack

| Layer      | Stack                                                                 |
|------------|-----------------------------------------------------------------------|
| Frontend   | React 18, TypeScript, Vite 7, Wouter, TanStack Query, Tailwind, shadcn/ui, Framer Motion |
| Backend    | Express 5, TypeScript, Passport.js (local + Google OAuth), express-session |
| Database   | PostgreSQL (Neon), Drizzle ORM, `connect-pg-simple` session store     |
| Tooling    | Vite (client build), esbuild (server bundle), `drizzle-kit push`      |
| Hosting    | Render (auto-deploys from `main`)                                     |

## Getting started

**Prerequisites:** Node 20+ and a PostgreSQL connection string (Neon's
free tier works great).

1. **Clone and install**
   ```bash
   git clone https://github.com/athopk2362/RVA-tennis.git
   cd RVA-tennis
   npm install
   ```

2. **Create a `.env` in the project root** with:
   ```bash
   # Required
   DATABASE_URL=postgresql://user:pass@host/db
   SESSION_SECRET=any-long-random-string

   # Optional
   PORT=5000
   NODE_ENV=development

   # Optional — enable Google sign-in when BOTH are present
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```

3. **Push the schema to your database**
   ```bash
   npm run db:push
   ```

4. **Start the dev server**
   ```bash
   npm run dev
   ```
   The app boots on http://localhost:5000 with hot-reload for both the
   client and server.

5. **(Optional) Seed test data** — see the seeding pattern in
   [`CLAUDE.md`](./CLAUDE.md#seed-test-data). Scripts like
   `npx tsx some-seed-script.ts` must live in the project root so their
   relative imports resolve.

### Other useful scripts

```bash
npm run build    # Production build (Vite client + esbuild server → dist/)
npm run start    # Run the production bundle
npm run check    # TypeScript type-check across the repo
npm run db:push  # Sync schema changes to the DB (drizzle-kit push)
```

## Project structure

```
client/src/
  pages/          Landing, Ladder, Matches, Schedule, Profile, Admin*
  components/     Layout, ChallengeModal, ReportScoreModal,
                  AdminRecordMatchModal, ui/ (shadcn primitives)
  hooks/          use-auth, use-ladder, use-matches, use-profiles,
                  use-availability, use-notifications, ...
  lib/            auth-utils, queryClient, utils

server/
  index.ts        Express entry point
  routes.ts       All API endpoints (REST)
  storage.ts      DatabaseStorage — every DB operation lives here
  db.ts           Drizzle connection
  seed.ts         Startup seeding

shared/
  schema.ts       Drizzle tables, Zod schemas, TypeScript types
                  — the single source of truth for the data model
  models/auth.ts  users + sessions tables (imported by schema.ts)
  routes.ts       Typed API route definitions
```

Path aliases in TypeScript / Vite: `@` → `client/src/`, `@shared` →
`shared/`, `@assets` → `attached_assets/`.

## Core business rules

### Ladder movement

When a match completes, the winner's rank is compared to the loser's. If
the **lower-ranked** player wins (the challenger moved _up_), they take
the loser's rank and every player in between — including the loser —
shifts down by one. If the higher-ranked player wins, nothing changes.
Example: #7 beats #5 → #7 becomes #5, old #5 → #6, old #6 → #7.

### Challenge range

You can challenge **up to 2 positions above** you (a real climb), or **1
position below** you (a "free game" — winning doesn't move the ladder,
but losing swaps you with them). Outside that range the _Challenge_
button is disabled.

### Scoring formats

- **Pro Set:** first to 8 games, win by 2. A tiebreak is played at 8-8.
- **Two Sets:** standard 6-game sets with 7-6 tiebreaks. If the match is
  1-1 in sets, a Match Tiebreaker is played to 10 (win by 2).

Each match records either format plus an outcome (`completed`, `retired`,
`default`). Defaults become `forfeit` status; everything else is
`completed`.

### Match lifecycle

`pending → scheduled → completed` is the happy path. A pending challenge
can also go to `cancelled` (rejected) or loop back to `pending` with
swapped players when the challenged player proposes a new date. Completed
or forfeited matches trigger the ladder-movement logic above.

## Deployment

The `main` branch auto-deploys to Render via [`render.yaml`](./render.yaml).
Environment variables are set in the Render dashboard — at minimum
`DATABASE_URL` and `SESSION_SECRET`. On each push, Render runs
`npm install --include=dev && npm run build` and then `npm start`.

## Contributing / deeper docs

Most of the architectural and business-logic detail lives in
[`CLAUDE.md`](./CLAUDE.md) — it covers cross-component communication
patterns, query-cache invalidation conventions, the challenge-flow state
machine edge cases, and the conventions used when adding new columns,
endpoints, or pages. Start there before making non-trivial changes.

PRs welcome. If you're unsure whether a change fits the direction of the
project, open an issue first so we can sync before you spend time.
