# How the OneField code is organized

A plain-English map of the folders. Update it whenever a folder or a key file is
added, moved or removed.

## Top level

| Path | What it is |
|---|---|
| `CLAUDE.md` | The project rules Claude follows when writing code. Read it first. |
| `app/` | The screens and web addresses of the app. One folder per screen. |
| `components/` | Shared building blocks used on many screens (buttons, cards). Empty for now. |
| `lib/` | The app's logic, kept out of the screens so it can be tested. |
| `supabase/migrations/` | Every change to the database, one file per change, in date order. |
| `tests/` | Automated checks. The folders mirror `lib/`. |
| `docs/` | Notes like this one. |
| `proxy.ts` | Runs before every page: keeps you signed in and sends signed-out visitors to the login page. |
| `.env.example` | The names of the settings the app needs (no real values). |

## Screens (`app/`)

| Path | Web address | What it does |
|---|---|---|
| `app/page.tsx` | `/` | Home: who you're signed in as and the firms you belong to. |
| `app/login/` | `/login` | Enter your email and get a one-time sign-in link. |
| `app/auth/callback/` | `/auth/callback` | Where the emailed link lands; finishes signing you in. |
| `app/auth/signout/` | `/auth/signout` | Signs you out. |

## Logic (`lib/`)

| Path | What it does |
|---|---|
| `lib/calc/` | Every calculation, so numbers are never typed by hand. |
| `lib/calc/time.ts` | Minutes between two clock times (11:10 to 12:36 = 86). |
| `lib/calc/hours.ts` | Total hours on site for the daily report (to − from − lunch). |
| `lib/calc/volume.ts` | Average pump flow and litres of air sampled. |
| `lib/checks/` | Every data check that raises a flag for the reviewer. |
| `lib/checks/flow-drift.ts` | Flags a pre/post pump flow change over the firm's limit. |
| `lib/db/` | All reading and saving of data. Screens never talk to the database directly. |
| `lib/db/session.ts` | Who is signed in (or send them to login). |
| `lib/db/memberships.ts` | Which firms you belong to, and your role in each. |
| `lib/supabase/` | The connection to Supabase (database and sign-in). |
| `lib/ai/` | Report drafting with AI. Empty for now. |
| `lib/env.ts` | Reads the app's settings and stops with a clear message if one is missing. |

## Database (`supabase/migrations/`)

| File | What it adds |
|---|---|
| `20261122000001_firms_profiles_memberships.sql` | Firms, people (profiles) and memberships (who belongs to which firm, as admin, reviewer or tech), with security rules so each firm only sees its own data. |
| `20261122000002_lock_rls_auto_enable.sql` | Stops Supabase's built-in "turn on security for new tables" helper from being called through the API (flagged by the Security Advisor). |

## Tests (`tests/`)

| Path | What it checks |
|---|---|
| `tests/calc/` | The calculations, using real numbers from past jobs. Run with `npm test`. |
| `tests/checks/` | The flags, e.g. a 4.0 → 3.0 LPM flow drop is flagged. |
| `tests/db/firm_isolation.sql` | Proves one firm can't see another firm's data. Runs against the database and undoes itself. |
