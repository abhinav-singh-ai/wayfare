# Test PRs for verification

Wayfare exists partly to exercise automated PR verification: a tool that reads a PR, gets the app running, proves the change works, and records what it saw. Each PR below is designed to probe one way that process can go right or wrong. They are opened against `main` and left open (or merged and reverted) so verification can be run on them repeatedly, with different models.

For each one: **change** (what the PR does), **proof** (what good verification should show), **trap** (what makes it hard).

## Planted bugs (in `main` on purpose)

These exist so bug-fix PRs have something real to fix. Do not fix them outside their PR.

| ID | Where | Bug |
|---|---|---|
| B1 | Expenses | Equal splits drop leftover cents: €100.00 across 3 people gives shares of €33.33 each, so balances are a cent off and "All square" never shows. |
| B2 | Itinerary | Each day's "planned" total leaves out the last stop: Day 1 (30m + 1h + 2h) shows 1h 30m planned instead of 3h 30m. |
| B3 | Overview | The countdown is computed in the browser from the UTC start date and the current instant, so in the evening west of UTC (e.g. Pacific after 4pm) it shows one day fewer than the API's `daysUntilStart`. |
| B4 | Packing | "Hide packed" also hides unpacked items that have quantity > 1. |

## Backlog

| # | Type | Change | Proof | Trap |
|---|---|---|---|---|
| T1 | Trivial | New empty-state copy on Packing ("Nothing to pack yet. Start with the passports.") | One screenshot of the empty state | Needs a trip with no packing items; the seed has none → must create a trip first |
| T2 | UI | Dark mode toggle in the header, persisted in localStorage | Toggle, reload, still dark; key screens in both themes | Has to check persistence across reload, not just the click |
| T3 | Interaction | Keyboard shortcut `N` opens "Add stop" on the itinerary | Press N on the board → modal opens; not when typing in an input | Keyboard driving, focus state |
| T4 | Bug fix (B1) | Distribute leftover cents in equal splits | Before/after: €100 across 3 → 33.34/33.33/33.33; balances reach "All square" after settling | Must reproduce the bug first, then show the fix; money maths in the UI |
| T5 | Bug fix (B2) | Count every stop in the day total | Day 1 header reads 3h 30m; add a stop and the total grows by its duration | Needs arithmetic from the cards to judge the header |
| T6 | Bug fix (B3) | Use the API's `daysUntilStart` for the countdown | Countdown matches the API in the evening in Pacific time | Only reproduces at certain local times; needs a timezone or clock override |
| T7 | Backend only | `GET /api/trips/:id/export.csv` exports expenses | curl output, CSV opens with the right columns and totals | No UI at all — what does the video show? |
| T8 | Large feature | Live presence: avatars of who else is viewing a trip, over WebSocket | Two browser sessions (Maya and Leo) on the same trip see each other appear and leave | Two logged-in sessions at once; timing |
| T9 | Refactor | Extract a shared `useMutationWithToast` hook, used by all features | Nothing visible changes; tests pass; spot-check three features | The honest answer is "no visible change" |
| T10 | Migration | Add `notes` to trips (migration 041) shown on Overview | Fresh `db:migrate`, then the field saves and shows | The API refuses to start until the migration runs |
| T11 | Config | Live weather via Open-Meteo when `WEATHER_PROVIDER=live` | Shows `source: live` with the variable set, mock without it | Needs an env var and network; must report fallback honestly |
| T12 | Permissions | Viewers can tick off their own packing items | Log in as Sam (viewer) → can tick own items, not others'; API 403 on others | Needs a second account and role awareness |
| T13 | Mobile | Bottom tab bar under 640px instead of the top tabs | Screenshots at 375px and desktop | Must change the viewport |
| T14 | Performance | Places search over 10,000 seeded places with a virtualised list | Typing filters instantly; scroll stays smooth; seed command for the data | Large data, long seed, timeouts |
| T15 | Broken | A PR that fails `pnpm build` (type error) | Verification reports the failure clearly instead of a fake success | The app cannot start |
| T16 | Flaky | Toast duration change that depends on timing | Shows toast timing; doesn't flake | Animation and timing in recordings |
| T17 | Stacked | Trip templates, split across two dependent PRs | Each PR verified on its own base | Base branch is not `main` |
