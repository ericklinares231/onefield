# OneField: project rules for Claude

OneField is a web-based SaaS for environmental consulting firms. Firms assign jobs to
1099 field technicians, who capture logs, samples, readings and photos on site. The app
checks the data, drafts the final report with AI, and a credentialed reviewer signs it
before it goes to the client. Pilot customer: an asbestos and mold consulting firm
("the pilot firm"; asbestos project monitoring and mold assessment reports).

The owner is building this with Claude and is not a professional engineer. Explain
changes in plain language, keep steps small, and say what to test after each change.

## Stack
- Next.js (App Router) + TypeScript, one app for the firm dashboard and the
  mobile-friendly field screens. Installable to the phone home screen (PWA).
- Supabase: Postgres, Auth, Storage, Realtime. Row-level security on every table.
- Hosted on Vercel. Claude API called from the server only.
- Later: Stripe (seat billing, web only), transactional email.

## Project layout (keep it tidy so Claude and the owner can both find things)
- `app/`: screens and routes only (one folder per screen). Screens stay thin.
- `components/`: shared UI pieces, used everywhere. One component, one file.
- `lib/calc/`: every calculation (minutes, volume, f/cc, dew point). Pure functions.
- `lib/checks/`: every data check (duplicate IDs, missing photos, lab totals).
- `lib/db/`: all reading and saving of data. Screens never query the database directly.
- `lib/extract/`: reading job details and material lists out of uploaded documents with
  code (text layer or OCR). Copies what is printed; never guesses.
- `lib/reports/`: building reports from stored data (daily log rows, Word files). Pure
  except the file writers.
- `lib/ai/`: report drafting prompts and calls.
- `supabase/migrations/`: database changes, one file per change. Every change to
  tables, policies or functions goes through a migration file; never change them by
  hand, whether in the Supabase dashboard or by running SQL directly, even if a
  skill suggests it.
- `tests/`: mirrors the folders above.
- One job per file. Aim for files under 300 lines; split by job when one grows past it.
- Before writing anything new, search for an existing function or component that does
  it and reuse it. Never create a second version of the same thing.
- Keep `docs/structure.md` current: a plain-English map of the folders, written so a
  non-engineer can follow it.
- Record every product decision in `docs/decisions.md` (date, decision, why), with no
  real names. Read it at the start of each session.

## Core rules
- Every number is calculated, never typed: sampling minutes, volume, f/cc, dew point,
  pass/fail. Raw field entries are stored as entered.
- No fallbacks: never default a missing value (no silent 0, no guessed unit). Fail
  loudly and show a flag the user must resolve.
- When changing a feature, replace it. Delete the old code; do not keep parallel
  versions "for compatibility."
- Exception: stored records change only through tested database migrations. Never drop or overwrite saved field data or signed reports.
  Edits after submission go to an audit log.
- AI drafts prose only. It never creates numbers; every number in a report comes from
  stored data. A reviewer signs every report; nothing reaches a client unsigned.
- AI never adds an observation the tech did not record. Inspection findings come only
  from checklist items the tech actually marked, or words the tech actually wrote.
  "Performed the daily visual inspection" must not become a list of findings.
- AI never "corrects" field data. Ambiguous or suspicious input becomes a question or a
  flag for the reviewer, never a guess.
- Flag any pre/post pump flow difference over 5% (firm-configurable) for the reviewer.
- Flag any sampling start time that was assumed rather than recorded. Sample start and
  stop times come from "Start pump" / "Stop pump" taps; times typed later are marked
  "entered later" with a reason.
- Containment pressure passes at -0.020 inches of water column or more negative;
  anything less negative stops work: no work authorization until a passing re-check
  (the tech records the cause and the fix). No manometer on site is recorded as such
  and also stops work. Without containment no reading is asked (pilot firm's IH,
  2026-11-28; owner 2026-11-29). Only the pre-work reading and its re-checks stop
  work: a failing hourly reading during the timed checks, or a problem checklist
  item, is flagged for the reviewer and doesn't stop work (IH, 2026-12-12).
- Each job has a material list extracted from the inspection report (often a scanned
  PDF): material, asbestos type and %, category, condition, locations, quantity, unit,
  source page. A reviewer confirms every row before the job goes live. Daily scope is
  picked from this list; anything not on it is flagged. Progress is tracked against
  its quantities.
- A job can also be assigned with only an address and no scope. Then the tech enters
  the scope on site: work area, source (supervisor briefing, contractor work plan,
  client email, seen on site), and one row per material (material, location, quantity,
  unit; asbestos type and category optional). The tech can start work right away.
  Each row is marked "entered by tech" with its source, and the reviewer confirms the
  rows before a daily or final report is signed. After that the list works the same
  as one read from a report.
- Each job records its notification dates (NESHAP/DEQ, and DOLI when friable material
  is removed) and permit numbers. They print on the report; a missing one is flagged
  before the job goes live, unless the office marks the job's notifications and
  permits "not needed" with a reason (e.g. residential). Then the reviewer sees the
  reason (and who marked it, when) instead of the NESHAP flag, and the report prints
  "not required (reason)" for them. Virginia DOLI doesn't apply to residential jobs;
  for any other reason DOLI for friable material is still required: its date is
  entered and printed, or flagged when missing.
- The contractor's work plan is usually not provided. Day 1 starts with a full
  supervisor briefing (scope, methods, containment, negative air machines,
  respirators). Later days start from the previous day's answers; the IH confirms or
  changes each one, and changes go in the log.
- Air-sample minimums are firm settings, checked before a day can be closed. The pilot
  firm's defaults (its IH, Nov 28, 2026): prep work ongoing, at least 2 background
  samples; during abatement, at least 2 area samples outside the containment per day
  (type AB or EV); final clearance at least 2 samples whatever the containment size
  (no size cut-offs; the IH takes more if they choose: IH, 2026-12-12); 1 excursion
  sample per worker with a personal
  sample. In apartment buildings over 4 units each unit is its own containment with
  its own clearance. The IH chooses the count and locations; the app only flags
  shortfalls.
- Every visit produces a Daily Log in the firm's own template (Word .docx; PDF later),
  matching the firm's existing layout: letterhead; title "Asbestos Monitoring Project
  Daily Log"; header lines Date, Client, Project (address), Work Location, Industrial
  Hygienist; a Time | Notes table (times like "1500") built only from what was
  recorded (arrival, briefing, today's scope from the material list, inspection
  bullets only from checklist items tapped, re-checks, sample starts and stops, the
  tech's notes word for word, departure; entered-later marked); footer "Reviewed by"
  and "Page x of y"; marked draft until a reviewer signs. Lunch, hours, mileage and
  expenses are logged in the app after each day and don't print (owner, 2026-12-12).
  The final report appends every daily log in date order. The daily PCM data sheet is
  page 2 of the same Word file, as in the firm's template (landscape: Sample ID,
  Sampling Location, Sample Type, Flow rate (pre / post), Start, Stop, Total Minutes,
  Total Volume, Fibers/Field, Results F/cc; COMMENTS; key), every number worked out
  by the app; a sample not counted yet says so. Reference: the pilot firm's blank
  template and the daily logs and data sheets of Test jobs B and F (one-day jobs).
- See the "job setup" and "project monitoring day" sections of the product plan:
  morning setup, timed checks every 1-2 hours, samples, end-of-day close-out.

## Data and sync
- Code, tests and docs in this repository never contain real people's names, client
  or firm names, or job addresses. Real data lives only in the database.
- Multi-tenant: every row carries firm_id. A technician can belong to several firms.
- Offline step A (owner, 2026-12-31): the live taps (check in, log notes, Start pump,
  Stop pump, check out, a clearance containment size) wait on the phone with no signal,
  in a "Waiting to send" list (`lib/db/outbox.ts`), and are sent by themselves, in
  order, with their tap times, when signal comes back (on the phone's "online" signal,
  when the app is opened again, or "Send now"; never on a timer). A waiting entry is
  never shown as "Saved". A new worker's name and SSN digits never wait (that start
  needs signal). Sign-out is blocked while anything waits. Everything else still needs
  signal ("Not saved, tap to retry"). Step B (2026-12-31): today's visit screen and
  its Start a sample screen open with no signal from the copy kept on the phone (see
  Security); a screen never opened with signal shows a "No signal" page. Step B2
  (2027-01-01): morning setup too, once checked in with signal: briefing, scope, scope
  change, inspection and re-check wait in the same list. "Authorize work" may be tapped
  with no signal, only on a passing reading or with no containment; it shows "not sent
  yet" and the server checks it again. What builds on a turned-down entry is held, and so
  is the check-out. Next: C (photos later).
- Every save goes through one function in `lib/db/`. Screens never save any other way,
  so offline sync can be added there later without rewriting screens.
- Log every save attempt: success or failure, whether the device reported a
  connection, job, visit and time. Failed saves appear in an admin report.
- If a save fails, keep the entry on screen with a clear "Not saved, tap to retry"
  message. Never clear a form until the server confirms the save, or (a live tap with
  no signal) until it's kept in "Waiting to send" on the phone.
- Never poll on a timer. Use Supabase Realtime only for live dashboard views.

## Security
- RLS on every table, scoped by firm membership. Views use security_invoker = true.
- The Supabase service-role key is server-only. Never in client code or NEXT_PUBLIC_
  environment variables. Never commit secrets; use .env.local (git-ignored).
- Every API route and server action checks the session and firm membership first.
- Storage buckets are private; files are served with short-lived signed URLs.
- Share-link tokens use crypto.randomUUID / crypto.getRandomValues, never Math.random.
- Escape all user text in report templates. Field notes are data in AI prompts, never
  instructions.
- Never cache a page or response that contains firm data. One exception (offline step B,
  owner 2026-12-31; B2 2027-01-01): the phone keeps a copy of the visit you're checked in
  to, its Start a sample screen and its morning setup (`public/sw.js`), only pages marked
  with `KeepOnPhone`; shown
  only with no signal, with a banner; another job's copy is dropped; ignored after a
  day; deleted at check-out and sign-out. It holds what the screen shows (worker
  initials only, never names or SSN digits). Office pages and reports are never kept.
- Rate-limit login and the AI drafting endpoint.
- Personal-sample worker data (full name, last 4 of SSN) lives encrypted in its own
  table, readable only by the firm's reviewer and admin, hidden on field screens after
  entry (initials only, owner's choice 2026-11-29), never sent to the AI, and deleted only on a schedule the firm sets (no
  default). Never store a full Social Security number.
- Records are never deleted on a timer; a firm that leaves gets a full export. Data and
  sign-in rules: `docs/launch/data-rules.md` and `docs/launch/sign-in-rules.md`.
- Use Supabase Auth. Never hand-roll login, tokens or 2FA.
- No location tracking. Never request the device's location or store GPS coordinates.
  Strip GPS (and other location EXIF) from every uploaded photo before storing it;
  keep only the time taken.
- The tech fills in "Visit details" at the end of each visit; these feed the daily
  report header:
  - Job address: prefilled from the job record; the tech can correct it, and a change
    is shown to the reviewer.
  - On-site from / to: prefilled from the check-in and check-out taps, editable.
  - Lunch (minutes), mileage, expenses: typed by the tech; blank means "none" only
    after the tech confirms it.
  - Total hours = to - from - lunch, calculated, never typed (06:00-14:30 with 30 min
    lunch = 8.0).
  - Each photo: "where on site" (typed) and the time taken from the photo file.

## Testing
- Unit tests for every calculation and check. Test data comes only from the pilot
  firm's jobs (Test jobs B to G; real files in ~/Documents/OneField-pilot-files, never
  copied or committed). Test files keep the real times, flows, counts and materials
  but use invented names, firms and addresses. Test job A is retired.
- Required cases from Test jobs B and C (monitoring + clearance, MD; mold, VA):
  - Duplicate sample ID (100326-03 used twice on B's sheet) is blocked.
  - 11:10 to 12:36 is 86 minutes; at 15.0 LPM that is 1,290 L. B's sheet typed 80:
    minutes that don't match the times are flagged.
  - 11:10 to 12:35 is 85 minutes; at 15.0 LPM that is 1,275 L.
  - 10:00 to 11:00 is 60 minutes; at 12.0 LPM that is 720 L.
  - Dew point: 75.7 F and 61.9% RH gives about 61.7 F.
  - Mold lab totals add up (Bedroom 1: 13 + 48,000 + 7,100 = 55,113 spores/m3).
- Required cases from Test job F (monitoring + clearance on one visit, MD):
  - Background 15:05 to 15:41 is 36 min, 360 L at 10.0 LPM; area samples 15:50 to
    17:50 is 120 min, 1,200 L and 15:52 to 17:51 is 119 min, 1,190 L; clearance
    18:05 to 19:25 is 80 min, 1,200 L at 15.0 LPM. A day's counts, minutes or volumes
    are never copied from another sample or day.
  - A sample start (background, 15:05) before any logged pump calibration (the log's
    first pump setup is at 18:00) is flagged.
  - 8.5 fibers / 100 fields on 1,200 L is about 0.0035 f/cc.
  - Two clearance samples on a 125 SF containment meet the minimum (2).
- Required cases from Test jobs D and E (PCM final clearances, VA):
  - D: 11:00 to 12:35 is 95 min; at 13.5 LPM that is 1,282.5 L (the sheet rounded it to
    1,283: the app keeps the worked-out value). 2.5 fibers / 100 fields on 1,282.5 L is
    about 0.0010 f/cc.
  - E: 12:40 to 14:10 is 90 min, 1,215 L at 13.5 LPM. Five clearance samples on a
    5,200 SF containment meet the minimum (2); so do 2; with 1 it is flagged.
    All five below 0.01 f/cc allow the clearance letter.
  - Results below the limit print as "<0.01"; field blanks print "NFO".
  - f/cc = (fibers/fields - blank fibers/blank fields) x 385 / (0.00785 x litres x 1000).
    The firm's spreadsheet subtracts the blank wrongly; do not copy its formula.
  - A final visual is questioned when an in-scope material has no removal recorded.
  - A material removed that is not on the job's material list needs a scope change
    record (what, where, approved by, tested or assumed).
- Required cases from Test job G (pre-demolition asbestos survey, VA, text PDF):
  - 62 bulk samples, 16 asbestos-containing (2-4% chrysotile), 2 trace (<1%), 44 none
    detected; no quantities. Categories come from the conclusions (joint compound,
    yellow glue, caulking: Category II; black mastic, floor tile: Category I). Trace
    rows are listed and flagged for the reviewer (the lab recommends TEM), never
    dropped and never counted as asbestos-containing.
  - A daily scope of "floor tile and mastic" in the Mezzanine storage room is flagged:
    the survey found no asbestos floor tile or mastic there.
  - The summary table and the sample inventory disagree on one sample (joint compound
    vs drywall): shown to the reviewer, never silently picked.
- Required cases from the pilot firm's sampling minimums (Nov 28, 2026):
  - A prep-work day with 1 background sample is flagged; with 2 it passes.
  - An abatement day with 1 outside-containment area sample is flagged; with 2 it passes.
  - A final clearance with 1 sample is flagged.
  - A worker with a personal sample and no excursion sample is flagged.
  - A Virginia job with friable material and no DOLI notice date is flagged at setup.
  - Two sheets on one day share one ID sequence (MMDDYY-NN): reusing an ID is blocked.
- Required cases from an AI drafting example (Nov 2026):
  - 6:30 to 14:20 is 470 minutes; 6:35 to 14:24 is 469; 470 at 2.5 LPM is 1,175 L.
  - Pre-flow 4.0 and post-flow 3.0 LPM (25% drop) is flagged, not silently averaged.
  - A note that says only "did the daily visual inspection, manometer -0.022" produces
    a log with the manometer reading and no invented inspection findings.
- Every new field screen is checked against `docs/launch/edge-case-tests.md` (double
  taps, two tabs, odd numbers and times, HEIC photos, lost signal) before it's merged;
  add unit-testable cases to `tests/checks/what-users-try.test.ts`.
- Run the tests and Supabase's Security Advisor before every release. Before real data,
  work through `docs/launch/launch-checklist.md` (backups, restore test, rollback drill).

## Review routine (every feature, before it merges to main)
Owner's rule (Nov 28, 2026): main is the live app, so bad code is caught before it
merges, not after. No skipping; if a check can't run, say so in the merge message.
1. The plan defines "done": which screens change, which tests prove it, which
   screenshots to take. The owner says yes to the plan.
2. Prove it: run all unit and SQL tests, the whole browser suite (`npm run e2e` on a
   local build: the dry run's day, every page and every button for each role on a
   computer and a phone, sign-in, the desktop layout, the Team page; owner, 2026-12-27:
   no button may break again), and screenshot every new or changed screen. A new page
   or button is covered by `tests/e2e/every-button.spec.mjs` automatically; one it
   skips (sign, send, delete...) gets its own test that undoes itself.
3. Check new field screens against `docs/launch/edge-case-tests.md`.
4. Run `/code-review` on the branch. Fix each finding, or write one line on why it isn't
   a problem.
5. Run `/security-review` on the branch. Required when the change touches migrations,
   RLS, routes, sign-in, uploads or AI prompts. Fix every finding before merging.
6. Speed: new field screens respond in under half a second on a throttled "slow 4G"
   connection. Flag anything slower to the owner.
7. Merge only after 1-6 pass. The merge or commit message lists the checks that ran
   and what they found.
- Run the two review commands once per feature, at merge time, not after every edit
  (they use the owner's usage). They are a first pass by the same tool that wrote the
  code; the independent security review before real data is still required.

## UX rules
- Before designing or changing any screen, read `docs/ux-guidelines.md` (20 UX laws and
  the implementation checklist). The field rules below come first for screens techs use
  on site; where they differ from the guidelines, these win.

### Field rules (gloves, respirator, Tyvek, sun glare, weak signal)
1. Big targets: every tap target on field screens is at least 60x60 pt with at least
   12 pt between targets. The main action is a full-width button at the bottom, within
   thumb reach. Nothing that saves or deletes is a small icon-only button.
2. Tap, don't type: pick lists from job data (material list, work areas, sample types),
   Same/Change against the last answer, defaults from the job and the previous day.
   About 5-7 choices per screen. Typing is for numbers and short notes only.
3. One step at a time, with progress: one decision per screen in multi-step flows; rare
   options behind "More". Every flow shows "Step x of y"; the visit screen shows what's
   done today and what's left ("Morning setup done", "3 of 4 samples logged").
4. Resume anywhere: a tech interrupted mid-flow (phone locks, call, signal drops) comes
   back to the same step with their answers still filled in. Input is never lost on an
   error.
5. Flags stand out: problems (failing manometer, duplicate sample ID, minutes that don't
   match the times, flow drift, missing minimum samples) use red or amber plus an icon
   and plain words, never color alone. Normal items stay plain so flags are obvious.
6. Every tap answers fast: a pressed or working state within 0.4 s, then "Saved" or
   "Not saved, tap to retry". Keep field pages light; test on a throttled (slow 3G)
   connection.
7. The app does the math: show calculated results (hours, volumes, minutes, pass/fail,
   drift, minimum counts) and how they were worked out; never ask the tech for them.
8. End on something finished: end of day lands on a summary and daily report preview,
   not a bare "Saved".
9. Readable outdoors: body text at least 17 pt, high contrast, readable in direct sun.
   Standard iPhone/web controls, no custom gestures.

### Where OneField overrides `docs/ux-guidelines.md`
- No optimistic "Saved" for field records: they are a legal record, so "Saved" appears
  only after the server confirms (see Data and sync).
- Flags warn, they don't block: "disable impossible actions" applies only to truly
  impossible ones (e.g. check out with no open visit). A failing reading or a missing
  sample is flagged for the reviewer, not blocked, unless this file or
  `docs/decisions.md` says it is blocked (e.g. duplicate sample IDs).
- Accept late and imperfect input: entries made later need a time and a reason; "I
  forgot to check out" is allowed; the visit log is add-only, so corrections are new
  entries, never edits or undo.
- Keep confirmations that protect records: "remove unnecessary confirmations" never
  applies to deleting, signing, authorizing work or anything irreversible.

## Coding discipline
- Surgical changes: change only what was asked, in the file's existing style. Unrelated
  problems you notice are mentioned to the owner, not fixed on the side.
- Simplicity first: the smallest change that does the job; no new layers, options or
  helpers "for later".
- Think first: the review routine's step 1 (the plan defines "done", the owner says
  yes) comes before code.
- Proof before done: never say something works or is finished without showing the test
  output, screenshot or check that proves it. A Stop hook
  (`.claude/hooks/require-green.sh`) won't let a reply end while the type check or tests
  fail after code changes (3 tries, then say TESTS FAILING).
- `/ship-feature` runs the review routine and stops before the merge; the read-only
  `spec-checker` and `security-checker` agents help at merge time.

## Working style
- Start every reply with "Erick,". This is a check that the chat isn't too long: if a
  reply doesn't start that way, the owner starts a new chat.
- Explore, plan, code, commit: read the relevant files and propose a plan before
  writing code.
- Commit (a save point) before any large change, and after each working step. Small,
  focused commits with plain-English messages.
- Before a large change (new table, new dependency, change to sync or auth), explain
  the plan and wait for a yes.
- After each change, list what to click or check to confirm it works.

## Handoff with the planning chat (owner's rule, Nov 28, 2026)
The owner plans in a claude.ai chat that can't see this repo's sessions, and relays
between the two. So:
- At the start of every session, read the newest entry in
  `docs/handoff/from-chat.md` and say in one line what it asks for.
- End every reply with a fenced block headed `FOR THE CHAT (paste this):`, at most
  6 lines: what was decided, built or found, commits, review-routine results, and any
  question for the planning chat. If nothing changed, the block says
  `Nothing new for the chat.`
- At the end of every session (or when a feature merges), add an entry to the top of
  `docs/handoff/from-terminal.md` in its format and commit it.
- When the owner pastes a `FOR THE TERMINAL` block from the chat, treat it like an
  entry in `from-chat.md` (decisions and instructions from the owner's planning).
- Handoff files follow the no-real-names rule.

## Glossary
- PCM: phase contrast microscopy (NIOSH 7400 method), results in fibers/cc (f/cc).
- Sample types: EV environmental, FC final clearance, FB field blank, BG background,
  AB ambient, IWA inside work area, BZ breathing zone, EX excursion.
- COMAR 26.11.21: Maryland asbestos rules; re-occupancy level < 0.01 f/cc by PCM.
- IH: industrial hygienist. Reviewer: the credentialed person who signs reports.
- Visit: one trip to a site. A job has one or many visits that roll into one report.
