# Wayfare — mini spec

Wayfare is a trip planner for small groups. One person creates a trip, invites friends, and together they plan the days, track who paid for what, and make sure nobody forgets their passport.

It is also a deliberately rich test bed for automated PR verification: a real frontend and backend that must be installed, migrated, seeded, started and logged into before anything can be checked.

## Who uses it

- **Owner** creates the trip, invites people, edits trip settings, can delete the trip.
- **Editor** plans: adds stops, logs expenses, edits packing lists.
- **Viewer** can see everything, change nothing.

## Surfaces

| Route | What it does |
|---|---|
| `/login` | Email + password login. Demo accounts listed on the page. |
| `/trips` | Your trips as cards (upcoming, then past). Create a trip. |
| `/trips/:id` | **Overview** — countdown, key stats, weather for the trip dates, next stop, who is coming. |
| `/trips/:id/itinerary` | **Itinerary board** — one column per day plus an "Unscheduled" tray. Drag stops between and within days. Add, edit, delete stops. |
| `/trips/:id/map` | **Map** — every stop as a pin coloured by day, route line per day, day filter, click a pin to see the stop. |
| `/trips/:id/expenses` | **Expenses** — list, add/edit (equal or custom split, foreign currency converted), balances ("Leo owes Maya €42.10"), settle up, spend-by-category chart and spend-by-day chart. |
| `/trips/:id/packing` | **Packing** — shared list and per-person lists, check off with undo toast, categories, progress bar. |
| `/trips/:id/people` | **People** — members with roles, invite by email (creates an invite link), change roles, remove members. |
| `/trips/:id/settings` | **Settings** (owner) — rename, destination, dates, currency, cover colour, delete trip. |
| `/invite/:token` | Invite landing page — preview the trip, accept. |

## Rules

- Money is stored as integer cents in the trip currency. An expense may be entered in another currency; it is converted with a fixed rate table and the original amount is kept.
- Equal splits divide to the cent; leftover cents go to the first members in the split so shares always sum to the total.
- Trip days are derived from start and end dates (inclusive). A stop has a `dayIndex` (0-based) or `null` when unscheduled, plus a `position` within its day.
- Shortening a trip moves stops on removed days to Unscheduled.
- Viewers get read-only UI (no add buttons, no drag) and the API rejects their writes with 403.

## Demo data

`pnpm db:reset` creates four users (password `wayfare123`):

| Email | Name |
|---|---|
| maya@wayfare.dev | Maya Chen |
| leo@wayfare.dev | Leo Okafor |
| priya@wayfare.dev | Priya Raman |
| sam@wayfare.dev | Sam Duarte |

and three trips, with dates relative to today so the countdown always works:

1. **Lisbon & Porto** — EUR, 5 days starting in 3 weeks, owner Maya, all four members, full itinerary, expenses and packing.
2. **Kyoto in autumn** — JPY, 7 days starting in ~11 weeks, owner Maya, Leo editor, Priya viewer, a light itinerary.
3. **Big Sur road trip** — USD, past trip, owner Leo, Maya viewer.

## Out of scope for the base build

Dark mode, live presence, CSV export, mobile bottom navigation, large-data lists, live weather API. These are reserved as **test PRs** for the verification work — see [TEST_PRS.md](TEST_PRS.md).
