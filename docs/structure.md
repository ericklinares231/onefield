# How the OneField code is organized

A plain-English map of the folders. Update it whenever a folder or a key file is
added, moved or removed.

## Top level

| Path | What it is |
|---|---|
| `CLAUDE.md` | The project rules Claude follows when writing code. Read it first. |
| `app/` | The screens and web addresses of the app. One folder per screen. |
| `components/` | Shared building blocks used on many screens: `ui.module.css` (shared look) and `labels.ts` (the words shown for stored codes). |
| `lib/` | The app's logic, kept out of the screens so it can be tested. |
| `supabase/migrations/` | Every change to the database, one file per change, in date order. |
| `tests/` | Automated checks. The folders mirror `lib/`. |
| `docs/` | Notes like this one. |
| `proxy.ts` | Runs before every page: keeps you signed in and sends signed-out visitors to the login page. |
| `.env.example` | The names of the settings the app needs (no real values). |

## Screens (`app/`)

| Path | Web address | What it does |
|---|---|---|
| `app/page.tsx` | `/` | Home: your assigned jobs (for techs) and your firms, with Jobs and (admins) Team buttons. |
| `app/login/` | `/login` | Enter your email and get a one-time sign-in link. |
| `app/auth/confirm/` | `/auth/confirm` | Where every emailed sign-in link lands, on any device; signs you in and accepts waiting invitations. |
| `app/firms/[firmId]/jobs/` | `/firms/…/jobs` | A firm's jobs (office sees all; techs see theirs). |
| `app/firms/[firmId]/jobs/new/` | `/firms/…/jobs/new` | Create a job (admins and reviewers). |
| `app/firms/[firmId]/jobs/[jobId]/` | `/firms/…/jobs/…` | One job: setup checks, assigned techs, material list, notifications and status. Techs can add material rows from the site. |
| `app/firms/[firmId]/team/` | `/firms/…/team` | A firm's Team page (admins only): invite people, change roles, remove, cancel invitations. |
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
| `lib/checks/email.ts` | Cleans up a typed email address and checks it looks valid. |
| `lib/checks/job-setup.ts` | Job setup flags: missing NESHAP date, Virginia friable material without DOLI date, unconfirmed materials, no tech. |
| `lib/checks/uuid.ts` | Checks an id in a web address is well formed. |
| `lib/db/` | All reading and saving of data. Screens never talk to the database directly. |
| `lib/db/session.ts` | Who is signed in (or send them to login). |
| `lib/db/memberships.ts` | Which firms you belong to, your role in each, and the "admins only" page check. |
| `lib/db/team.ts` | A firm's members and invitations: list, invite, cancel, change role, remove. |
| `lib/db/jobs.ts` | Jobs: list, get one, create, notifications, status. |
| `lib/db/job-people.ts` | Who is assigned to a job: list, assign, remove. |
| `lib/db/materials.ts` | A job's material list: list, add, confirm, delete unconfirmed rows. |
| `lib/db/invitations.ts` | Accepts any invitations waiting for your email when you sign in. |
| `lib/supabase/` | The connection to Supabase (database and sign-in). |
| `lib/supabase/mailer.ts` | Sends a sign-in email to any address (used for sign-in and invitations). |
| `lib/ai/` | Report drafting with AI. Empty for now. |
| `lib/env.ts` | Reads the app's settings and stops with a clear message if one is missing. |

## Database (`supabase/migrations/`)

| File | What it adds |
|---|---|
| `20261122000001_firms_profiles_memberships.sql` | Firms, people (profiles) and memberships (who belongs to which firm, as admin, reviewer or tech), with security rules so each firm only sees its own data. |
| `20261122000002_lock_rls_auto_enable.sql` | Stops Supabase's built-in "turn on security for new tables" helper from being called through the API (flagged by the Security Advisor). |
| `20261122000003_invitations.sql` | Invitations (who an admin has invited, as what) and the function that adds you to a firm when you sign in with an invited email. |
| `20261122000004_invitations_fk_indexes.sql` | Speed-up indexes for the invitations table. |
| `20261122000005_jobs_assignments_materials.sql` | Jobs, job assignments and material lists. Office (admins, reviewers) see all firm jobs; techs see only jobs assigned to them; techs can add material rows marked "entered by tech" but not confirm them. |

## Tests (`tests/`)

| Path | What it checks |
|---|---|
| `tests/calc/` | The calculations, using real numbers from past jobs. Run with `npm test`. |
| `tests/checks/` | The flags, e.g. a 4.0 → 3.0 LPM flow drop is flagged. |
| `tests/db/firm_isolation.sql` | Proves one firm can't see another firm's data. Runs against the database and undoes itself. |
| `tests/db/jobs.sql` | Proves techs see only assigned jobs, can't confirm or fake report rows, firms stay separate, and removed techs lose access. |
| `tests/db/invitations.sql` | Proves only admins can invite, only the invited email can join, and firms can't see each other's invitations. |

## Supabase settings that live outside the code

- **Email templates** (Authentication → Emails): the "Confirm signup" and "Magic Link"
  emails link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`.
- **Site URL** (Authentication → URL Configuration): `https://app.onefields.app`.
- **Email sending** (Authentication → Emails → SMTP): Resend, from `noreply@onefields.app`.
- **Known Security Advisor note:** `claim_my_invitations` is a "security definer"
  function callable by signed-in users on purpose; it only ever uses the caller's own
  verified email.
