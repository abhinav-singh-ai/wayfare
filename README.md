# Wayfare

Plan trips together. Days on a drag-and-drop board, stops on a map, shared expenses split to the cent, and a packing list nobody forgets.

A full-stack TypeScript monorepo: React + Vite + Tailwind on the front, Hono + SQLite on the back.

## Quick start

Requires Node 22.13+ and pnpm.

```bash
pnpm install
pnpm db:reset   # create the SQLite database with demo data
pnpm dev        # API on http://localhost:4000, app on http://localhost:5173
```

Open http://localhost:5173 and log in as **maya@wayfare.dev** / **wayfare123** (or click a demo account on the login page).

| Demo user | What they can do |
|---|---|
| maya@wayfare.dev | Owns *Lisbon & Porto* and *Kyoto*, viewer on *Big Sur* |
| leo@wayfare.dev | Editor on Lisbon and Kyoto, owns *Big Sur* |
| priya@wayfare.dev | Editor on Lisbon, viewer on Kyoto |
| sam@wayfare.dev | Viewer on Lisbon, editor on Big Sur |

All passwords are `wayfare123`.

## Configuration

All optional, read from the environment:

| Variable | Default | |
|---|---|---|
| `API_PORT` | `4000` | API port (the web dev server proxies `/api` here) |
| `WEB_PORT` | `5173` | Web dev server port |
| `DATABASE_PATH` | `apps/api/data/wayfare.db` | SQLite file, relative to the repo root |
| `WEATHER_PROVIDER` | unset | Set to `live` to use real forecasts from [Open-Meteo](https://open-meteo.com) (no API key) for trip days within the next 16 days. Anything else, or any failure, uses the simulated forecast. |

## Scripts

| | |
|---|---|
| `pnpm dev` | Run API and web together with reload |
| `pnpm db:migrate` | Apply pending migrations (the API refuses to start if any are pending) |
| `pnpm db:reset` | Delete the database, migrate and seed |
| `pnpm typecheck` · `pnpm test` · `pnpm build` | Checks; `pnpm check` runs all three |

## Project layout

```
apps/api        Hono API, SQLite (node:sqlite), migrations, seed, Vitest tests
apps/web        React app (React Router, TanStack Query, Tailwind v4)
packages/shared Types, zod schemas, money and date helpers
packages/ui     Design-system components
docs/           Spec, architecture, contribution rules
```

See [docs/SPEC.md](docs/SPEC.md) for what the app does and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how it is put together.
