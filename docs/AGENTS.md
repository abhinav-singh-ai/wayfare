# Rules for feature work (humans and agents)

Read [SPEC.md](SPEC.md) and [ARCHITECTURE.md](ARCHITECTURE.md) first.

## Stay in your lane

- Only edit the files your feature owns (see "Feature ownership" in ARCHITECTURE.md), plus tests for them.
- Do **not** edit `package.json`, `pnpm-lock.yaml`, `app.ts`, `App.tsx`, `layouts/`, `lib/`, `packages/shared` or `packages/ui`. Every library you need is already installed: `@dnd-kit/*`, `leaflet` + `react-leaflet`, `recharts`, `lucide-react`, `zod`.
- If you truly need a change to a shared file (a new shared type, a fix in a UI component), keep it tiny, explain it in the PR description under **Shared changes**, and don't change existing signatures.
- Schema changes: add a migration in your number range. Never edit `001_init.sql`.

## Quality bar

- API: validate every body with `parseBody` and a zod schema; check roles with `requireTripRole` / `requireRoleForChild`; viewers get 403 on writes. Add Vitest tests in `apps/api/test/<feature>.test.ts` covering the happy path, validation and permissions.
- Web: loading skeleton, empty state, error state. Read-only UI for viewers (`useTripContext().canEdit`). Accessible names on all controls; `data-testid` on key elements. Invalidate queries after mutations. Use components from `@wayfare/ui` and the theme tokens — no new colours.
- It must look good. Warm paper palette, Fraunces for headings (`font-display`), generous spacing, small uppercase labels. Look at `pages/TripsPage.tsx` and `layouts/TripLayout.tsx` for the house style.

## Before you open a PR

```
pnpm typecheck && pnpm test && pnpm build
```

all pass. Then run the app on your own ports (so you don't collide with others) and check your feature by hand with curl against the API:

```
DATABASE_PATH=apps/api/data/<feature>.db pnpm db:reset
API_PORT=<api> DATABASE_PATH=apps/api/data/<feature>.db pnpm --filter @wayfare/api start
API_PORT=<api> WEB_PORT=<web> pnpm --filter @wayfare/web dev
```

## Git

- Branch `feat/<feature>` from `main`. Small, regular commits with clear messages.
- PR title: `<Feature>: <what it does>`. Description: what changed, how to try it (which demo user, which trip, which tab), screenshots if you have them, tests added, and any **Shared changes**.
