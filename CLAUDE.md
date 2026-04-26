# RVA Tennis Ladder - CLAUDE.md

## Project Overview
Tennis challenge ladder app for a Richmond, VA tennis league. Players challenge each other, report scores, and rankings shift automatically on the ladder.

## Tech Stack
- **Frontend:** React 18 + TypeScript, Tailwind CSS, shadcn/ui, Wouter routing, React Query (TanStack)
- **Backend:** Express.js 5 + TypeScript, Passport.js (local auth)
- **Database:** PostgreSQL (Neon-hosted) via Drizzle ORM
- **Build:** Vite 7 (frontend), esbuild (backend)
- **Dev server:** `npm run dev` on port 5000

## Quick Start
```bash
npm run dev          # Start dev server (port 5000)
npm run db:push      # Push schema changes to DB (drizzle-kit push)
npm run build        # Production build
npm run check        # TypeScript type checking
```

**Important:** After schema changes, run `npm run db:push` AND restart the dev server for changes to take effect.

**Environment:** Requires `.env` with `DATABASE_URL` (Neon PostgreSQL connection string).

## Project Structure
```
client/src/
  pages/          Landing, Ladder, Matches, Schedule, Profile
  components/     Layout, ChallengeModal, ReportScoreModal, ui/ (shadcn)
  hooks/          use-auth, use-ladder, use-matches, use-profiles,
                  use-availability, use-notifications, use-mobile, use-toast
  lib/            auth-utils, queryClient, utils
server/
  index.ts        Express entry point
  routes.ts       All API endpoints
  storage.ts      DatabaseStorage class (all DB operations)
  db.ts           Drizzle DB connection
  seed.ts         Database seeding
shared/
  schema.ts       Drizzle tables, Zod schemas, TypeScript types
  routes.ts       API route definitions with input/output schemas
```

## Path Aliases
- `@` → `client/src/`
- `@shared` → `shared/`
- `@assets` → `attached_assets/`

## Database Schema (shared/schema.ts)

### Tables
- **users** — id (UUID), username, password, email, firstName, lastName, profileImageUrl, timestamps
- **profiles** — userId (FK), bio, handedness (right/left), backhand (1h/2h), matchPreference (pro_set/two_set), preferredCourt, preferredCourtOther, rank (integer), phoneNumber, utrRating, isActive
- **matches** — player1Id, player2Id, winnerId, date, location, status (pending/scheduled/completed/forfeit/cancelled), score (JSONB), notes
- **availabilities** — userId, date, isAvailable
- **accessCodes** — code, email, usedBy, usedAt, isActive

### Key Types
- `UserWithProfile` — User joined with optional Profile
- `MatchWithPlayers` — Match with full player1, player2, winner objects
- `UpdateMatchScoreRequest` — { status, winnerId, score: { format, sets[], tiebreak? } }

## Core Business Logic

### Match Lifecycle
`pending` → `scheduled` (player2 accepts) → `completed` (score reported)
`pending` → `cancelled` (player2 rejects)
`pending` → `pending` (player2 proposes new date — swaps player1/player2)

### Ladder Ranking Rules (storage.ts → updateLadderPosition)
- **Lower-ranked player wins:** Winner takes loser's rank. Everyone between (including loser) shifts down by 1.
  - Example: #7 beats #5 → #7 becomes #5, old #5 becomes #6, old #6 becomes #7
- **Higher-ranked player wins:** No rank change.
- Rankings are based purely on rank numbers, not who initiated the challenge.

### Challenge Rules
- Can challenge 1-2 positions above
- Can challenge 1 position below

### Scoring Formats
- **Pro Set (8 games):** First to 8 wins. Win by 2 required (no 8-7). Tiebreak at 8-8.
- **Two Sets (Best of 3):** Standard sets to 6 (tiebreak at 6-6). If 1-1 in sets, play Match Tiebreaker to 10.
- **Default:** No scores recorded — dashes shown instead of inputs.
- **Retired:** Partial scores recorded, winner selected manually.

## API Endpoints (server/routes.ts)

### Auth
- `POST /api/auth/login` — Local username/password login
- `POST /api/auth/register` — Register with access code
- `POST /api/auth/logout` — Logout
- `GET /api/auth/me` — Current user

### Matches
- `GET /api/matches` — List matches (optional ?userId filter)
- `GET /api/matches/:id` — Get single match
- `POST /api/matches` — Create challenge (player1Id = auth user)
- `PUT /api/matches/:id` — Report score (triggers ladder update on completion)
- `PATCH /api/matches/:id/accept` — Accept challenge (player2 only)
- `PATCH /api/matches/:id/reject` — Reject challenge (player2 only)
- `PATCH /api/matches/:id/reschedule` — Propose new date (player2 only, swaps player1/player2)

### Ladder
- `GET /api/ladder` — All active ranked players sorted by rank

### Profiles
- `GET /api/profiles/:userId` — Get profile
- `PUT /api/profiles/:userId` — Update profile

### Availability
- `GET /api/availability` — Get availability (optional ?userId, startDate, endDate)
- `POST /api/availability` — Create availability record
- `DELETE /api/availability/:id` — Remove availability

### Access Codes
- `POST /api/access-codes/verify` — Verify invite code
- `POST /api/access-codes` — Create new code
- `GET /api/access-codes` — List all codes

## Key Implementation Patterns

### Cross-Component Communication
Notification bell → Matches page modal uses URL query params + custom DOM events:
```ts
// Layout.tsx: Navigate and dispatch event
navigate(`/matches?respond=${match.id}`);
setTimeout(() => window.dispatchEvent(new Event("respond-to-match")), 50);

// Matches.tsx: Listen for the event
window.addEventListener("respond-to-match", checkRespondParam);
```

### Frozen Header + Scrollable List (Ladder.tsx)
Uses flex column layout with `overflow-hidden` parent and `overflow-y-auto` child. Auto-scrolls to center the logged-in player using `useRef` + `requestAnimationFrame`.

### React Query Cache Invalidation
After score submission, both `/api/matches` and `/api/ladder` queries are invalidated to refresh the UI.

## Test Accounts
Run `npm run db:push` then seed via the script in `server/seed.ts`. The seed
creates anonymized test players with a default password — see the seed script
for the current value (do not commit real credentials here).

## Git Info
- Local launch config lives at `.claude/launch.json` (gitignored). Recreate
  locally if needed; example:
  ```json
  {
    "version": "0.0.1",
    "configurations": [
      { "name": "RVA Ladder Dev Server", "runtimeExecutable": "npm",
        "runtimeArgs": ["run", "dev"], "port": 5000 }
    ]
  }
  ```

## Common Tasks

### Add a new database column
1. Add column in `shared/schema.ts`
2. Update any Zod schemas/types that reference the table
3. Run `npm run db:push` (or `npx drizzle-kit push`)
4. Restart the dev server
5. Update relevant API endpoints in `server/routes.ts`
6. Update frontend forms/display

### Add a new API endpoint
1. Define route schema in `shared/routes.ts` (if using typed routes)
2. Add handler in `server/routes.ts`
3. Add storage method in `server/storage.ts` if new DB queries needed
4. Add React Query hook in appropriate `client/src/hooks/` file
5. Wire into component

### Seed test data
```bash
export $(cat .env | xargs) && npx tsx seed-script.ts
```
Scripts must be in the project directory (not /tmp/) to resolve relative imports.
