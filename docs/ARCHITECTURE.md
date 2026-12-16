# Wayfare — architecture

## Layout

```
wayfare/
├── apps/
│   ├── api/                 Hono on Node, SQLite via built-in node:sqlite
│   │   ├── migrations/      NNN_name.sql, applied in order, tracked in _migrations
│   │   └── src/
│   │       ├── app.ts       createApp(db) — mounts every router
│   │       ├── index.ts     starts the server (API_PORT, default 4000)
│   │       ├── db/          open, migrate, seed, ids, tx helper
│   │       ├── lib/         auth (sessions, middleware), permissions, http errors, validation
│   │       └── routes/      one file per feature: auth, trips, itinerary, expenses, packing, members, overview
│   └── web/                 Vite + React + TypeScript + Tailwind v4
│       └── src/
│           ├── lib/         api client, auth, trip hooks, formatting
│           ├── layouts/     AppShell, TripLayout (header + tabs)
│           ├── pages/       Login, Trips, NotFound
│           └── features/    one folder per feature (overview, itinerary, map, expenses, packing, people, settings, invite)
├── packages/
│   ├── shared/              Types, zod schemas, currency table, date + money helpers (used by api and web)
│   └── ui/                  Design-system components (Button, Card, Modal, Toast, …)
└── docs/
```

## Running

```
pnpm install
pnpm db:reset        # migrate + seed (apps/api/data/wayfare.db)
pnpm dev             # api on :4000, web on :5173 (proxy /api → api)
```

Ports and DB path come from env so several copies can run side by side: `API_PORT`, `WEB_PORT`, `DATABASE_PATH`.

## Backend conventions

- Every router is a function `xRoutes(db: Db)` returning a `Hono<AppEnv>` and mounted under `/api` in `app.ts`. All feature routers already exist and are mounted; features only edit their own file.
- Columns are camelCase in SQL so rows map straight to the shared types. IDs are prefixed strings (`trp_…`, `stp_…`) from `newId(prefix)`.
- Auth: cookie `wf_session` (httpOnly). `requireAuth` sets `c.get('user')`. `requireTripRole(db, c, tripId, 'viewer' | 'editor' | 'owner')` returns the membership or throws 403/404.
- Validate bodies with `parseBody(c, schema)` using schemas from `@wayfare/shared`. Errors are `{ error: { code, message } }` via `HttpError`.
- Schema changes go in a new migration. Each feature owns a number range so parallel work never collides: itinerary 010–019, expenses 020–029, packing 030–039, members 040–049, overview 050–059.
- Tests: Vitest, `apps/api/test/*.test.ts`, using `makeTestApp()` (in-memory DB, migrated and seeded) and `loginAs(app, email)`.

## API contract

All under `/api`. 🧱 = built in the foundation, everything else is built by its feature owner.

| Method & path | Role | Owner |
|---|---|---|
| `POST /auth/login` · `POST /auth/logout` · `GET /auth/me` · `POST /auth/signup` | — | 🧱 |
| `GET /trips` · `POST /trips` · `GET /trips/:tripId` | member | 🧱 |
| `PATCH /trips/:tripId` · `DELETE /trips/:tripId` | owner | members |
| `GET /trips/:tripId/stops` | viewer | 🧱 |
| `POST /trips/:tripId/stops` · `PATCH /stops/:stopId` · `DELETE /stops/:stopId` · `POST /trips/:tripId/stops/reorder` | editor | itinerary |
| `GET /trips/:tripId/expenses` · `POST …/expenses` · `PATCH /expenses/:id` · `DELETE /expenses/:id` | viewer / editor | expenses |
| `GET /trips/:tripId/balances` · `POST /trips/:tripId/settlements` · `GET /rates` | viewer / editor | expenses |
| `GET /trips/:tripId/packing` · `POST …/packing` · `PATCH /packing/:id` · `DELETE /packing/:id` · `POST …/packing/reorder` | viewer / editor | packing |
| `GET /trips/:tripId/members` · `PATCH …/members/:userId` · `DELETE …/members/:userId` | viewer / owner | members |
| `GET /trips/:tripId/invites` · `POST …/invites` · `DELETE /invites/:id` | owner | members |
| `GET /invites/:token` · `POST /invites/:token/accept` | auth | members |
| `GET /trips/:tripId/summary` · `GET /trips/:tripId/weather` | viewer | overview |

Request and response shapes are the zod schemas and types in `packages/shared/src`.

## Frontend conventions

- Routing in `apps/web/src/App.tsx` is complete; each tab renders `features/<name>/index.tsx`. Features only edit their own folder (plus their own small additions to `packages/ui` if truly shared — prefer local components).
- Data: TanStack Query. Use `api.get/post/patch/del` from `lib/api.ts`. Query keys: `['trip', tripId, '<feature>']`. Invalidate on mutation.
- `useTripContext()` gives `{ trip, role, canEdit, isOwner, members }` inside a trip route.
- Styling: Tailwind with the tokens in `apps/web/src/index.css` (`paper`, `ink`, `accent`, `moss`, `sky`, `sand`, `line`, `muted`; `font-display` is Fraunces). Components from `@wayfare/ui`.
- Every interactive element gets an accessible name; important ones also get `data-testid`.
- Every screen handles loading (skeleton), empty and error states.

## Feature ownership (build phase)

| Feature | API file | Web folder | Migrations |
|---|---|---|---|
| Itinerary board | `routes/itinerary.ts` | `features/itinerary` | 010–019 |
| Map | — (reads stops) | `features/map` | — |
| Expenses | `routes/expenses.ts` | `features/expenses` | 020–029 |
| Packing | `routes/packing.ts` | `features/packing` | 030–039 |
| People, invites, settings | `routes/members.ts` | `features/people`, `features/settings`, `features/invite` | 040–049 |
| Overview + weather | `routes/overview.ts` | `features/overview` | 050–059 |
