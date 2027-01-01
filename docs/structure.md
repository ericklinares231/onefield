# How the OneField code is organized

A plain-English map of the folders. Update it whenever a folder or a key file is
added, moved or removed.

## Top level

| Path | What it is |
|---|---|
| `CLAUDE.md` | The project rules Claude follows when writing code. Read it first. |
| `app/` | The screens and web addresses of the app. One folder per screen. |
| `components/` | Shared building blocks used on many screens: `ui.module.css` (shared look), `labels.ts` (the words shown for stored codes), `local-time.tsx` (shows a stored time in the reader's own time zone), `choice-buttons.tsx` (big one-tap answers like Full / Mini / None), `briefing-summary.tsx`, `inspection-summary.tsx` and `scope-summary.tsx` (a saved briefing, pre-work inspection or today's scope, read-only), `sign-out-button.tsx`, `confirm-delete.tsx` (a Delete button that asks "Delete X? This can't be undone." first), `asbestos-type-input.tsx` (the "Asbestos type and %" box with an N/A button), `entered-later-fields.tsx` ("this happened earlier": the time and a reason), `save-status.tsx` ("Not saved, tap to retry", "Saved at …" and "kept on this phone, not saved yet"), `outbox-provider.tsx` (sends the waiting taps when signal comes back, on the visit and Start a sample screens), `waiting-panel.tsx` ("Waiting to send": the taps kept on the phone, Send now), `waiting-samples.tsx` (samples started with no signal, with Stop pump), `samples-section.tsx` (a visit's air samples, on the visit screen and the daily report preview), `stop-sample-form.tsx` (post flow → Stop pump; after check-out, the time entered later), `count-sample-form.tsx` (fibers and fields counted; a recount asks why) `result-line.tsx` (a sample's f/cc with the working, or what's missing), `count-history.tsx` (every count of a recounted sample) `clearance-verdicts.tsx` (final clearance per work area), `work-area-minimums.tsx` (sampling minimums per work area: today's work, counts against what's needed, on-site changes), `activities-form.tsx` (today's work: prep / abatement / final clearance, "Same as last visit") and `change-minimum-form.tsx` (the IH changes a minimum, today only or rest of the job, with a reason). Field screens: `field-page.tsx` (the frame: back link, title, "Step x of y", big sizes; and `BottomBar` for the main action), `field.module.css` (the field sizes: 60 px targets, 17 px text), `flag.tsx` (a flag in color + icon + words), `speak-button.tsx` (Speak: the phone's speech-to-text into a note box, for the tech to check), `toggle.tsx` (a big on/off answer instead of a tick box). Office on a computer: `office-shell.tsx` (sidebar + top bar around the page, 1024 px and up), `office-sidebar.tsx` (pages, jobs by date, the open job's visits, report and materials, dots for what's to sign), `office-crumbs.ts` ("where you are" in the top bar). |
| `scripts/set-test-passwords.mjs` | Gives the four test people (@example.test) a new random password each, saved only in .env.local on this Mac, for testing by hand. |
| `public/sw.js`, `public/offline.html`, `app/manifest.ts` | Offline step B: the service worker (keeps the app's own files and a copy of today's open visit and its Start a sample screen, for no signal), the "No signal" page for a screen never opened with signal, and the app manifest (opens from the home screen like an app). `components/register-sw.tsx` turns the worker on, `keep-on-phone.tsx` marks a page as today's open visit, `no-signal-banner.tsx` says when a kept copy is showing. |
| `lib/checks/setup-records.ts`, `lib/db/use-setup-data.ts` | Offline step B2: morning setup as the phone shows it: the page's data plus this phone's own answers (waiting to send, or confirmed since the page was loaded), by the server's rules. `components/setup-link.tsx` moves between setup's screens without asking the server, `saved-time.tsx` says "saved at" or "not sent yet". The screens are in `app/.../visit/setup/setup-screens.tsx`; `visit/setup-today.tsx` shows where setup stands on the visit screen. |
| `public/brand/` | The OneField logo files (SVG): the wordmark for headers, the mark alone, on light, dark or orange, the sway and loading animations, app icons. The browser tab and iPhone home-screen icons are `app/icon.svg`, `app/favicon.ico` and `app/apple-icon.png`. `components/brand-wordmark.tsx` puts the wordmark at the top of the home and sign-in screens; `components/loading-mark.tsx` is the spinner beside the words of a longer wait. |
| `lib/` | The app's logic, kept out of the screens so it can be tested. |
| `supabase/migrations/` | Every change to the database, one file per change, in date order. |
| `tests/` | Automated checks. The folders mirror `lib/`. |
| `docs/launch/` | What must be true before real data: data rules, sign-in rules, threat map, launch checklist, and the "what users will try" test list. |
| `docs/` | Notes like this one; `build-plan.md`: what's left before the first field test, in order; `decisions.md`: every product decision with its date and reason; `open-questions.md`: questions still waiting on an answer, what the app does meanwhile and where to change it; `ux-guidelines.md`: the owner's 20 UX laws, read before designing any screen (field-screen rules and exceptions are in CLAUDE.md). |
| `proxy.ts` | Runs before every page: keeps you signed in and sends signed-out visitors to the login page. |
| `scripts/cleanup-orphan-documents.mjs` | Lists uploaded PDFs that no job document points to and deletes them only when you type yes for each. You run it; it asks for the Supabase secret key and never saves it. |
| `.env.example` | The names of the settings the app needs (no real values). |
| `.claude/skills/` | Extra know-how for Claude from Supabase (Supabase in general, and database best practices), installed with `npx skills add supabase/agent-skills`. Where they differ from `CLAUDE.md`, `CLAUDE.md` wins. |
| `skills-lock.json` | Records the exact version of those skills, so they can be reinstalled the same way. |

## Screens (`app/`)

| Path | Web address | What it does |
|---|---|---|
| `app/page.tsx` | `/` | Home: your assigned jobs (for techs) and your firms, with Dashboard (admins and reviewers), Jobs, and (admins) Team and Save report buttons. |
| `app/login/` | `/login` | Enter your email and get a one-time sign-in link. |
| `app/auth/confirm/` | `/auth/confirm` | Where every emailed sign-in link lands, on any device; signs you in and accepts waiting invitations. |
| `app/firms/[firmId]/` | `/firms/…` | Firm dashboard (admins and reviewers; Home → Dashboard): who is on site now, what needs attention (forgotten check-outs, visits without details, visits checked out in the last 7 days short of the sampling minimums, failed saves for admins, job setup checks), and hours by person (techs and reviewers who do visits) for this week and last week from visit details only. `dashboard-sections.tsx` holds the three parts; `pick-week.tsx` lets the browser say which week is "this week" in the reader's time zone. Shows what's true when opened; refresh to update. |
| `app/firms/[firmId]/jobs/` | `/firms/…/jobs` | A firm's jobs (office sees all; techs see theirs). |
| `app/firms/[firmId]/jobs/new/` | `/firms/…/jobs/new` | Create a job by typing it in (admins and reviewers), or go to "Start from a document". |
| `app/firms/[firmId]/jobs/new/quick/` | `/firms/…/jobs/new/quick` | Quick job (office): type the job in one line, tap Read it, check what was read (anything missing has a "!"), pick a tech or assign later, Create job. |
| `app/firms/[firmId]/jobs/new/document/` | `/firms/…/jobs/new/document` | Upload an inspection report or work plan (PDF). The browser uploads it to the firm's private folder, then the server reads every page. |
| `app/firms/[firmId]/jobs/new/document/[documentId]/` | `/firms/…/jobs/new/document/…` | Check what was read (job details and one row per material quantity, each with its page), fix anything, then Create job. |
| `app/firms/[firmId]/documents/[documentId]/` | `/firms/…/documents/…?page=2` | Opens a document (checks who's asking, then a link that works for 10 minutes). |
| `app/firms/[firmId]/jobs/[jobId]/` | `/firms/…/jobs/…` | One job: setup checks, assigned techs, documents, material list (with "page 2" links and a work-area box for rows read from a document), notifications, status, and (admins only) Delete job. Techs can add material rows from the site. The material list is one card per material (`material-card.tsx`), grouped by work area with counts; Delete asks first. `notices-form.tsx`: Notifications and permits, with Needed / Not needed (Residential or another reason). |
| `app/firms/[firmId]/jobs/[jobId]/visit/` | `/firms/…/jobs/…/visit` | The tech's screen for today's visit: big Check in button, "Today" (what's done and what's left per work area), add to the log (now, or "this happened earlier" with a reason), check out. Failed saves stay on screen with Retry; unsaved entries are kept on the phone. With no signal, the live taps wait in "Waiting to send" (`check-in-area.tsx`: a check-in that's waiting, with the log and check-out). |
| `app/firms/[firmId]/worker-data/` | `/firms/…/worker-data` | Worker data (admins): when worker names and SSN last 4 are deleted, and who viewed them. |
| `app/firms/[firmId]/minimums/` | `/firms/…/minimums` | Sampling minimums (admins): the numbers for new visits, a form to change them, and every past version. |
| `app/firms/[firmId]/jobs/[jobId]/report/` | `/firms/…/jobs/…/report` | The job's final report (office, or a tech on the job): what's missing, visits left out of the report (office, with a reason), the letter, Claude's draft of the description (edit a section, or ask Claude to change it; shown before it's kept), the firm's locked paragraphs and Table I, sign (reviewers and admins), signed copies, history. `context.ts` loads it; `actions.ts` saves; `sign-actions.ts` and `signing.ts` sign; `file/` downloads a signed copy as Word or PDF (`&format=pdf`). |
| `app/firms/[firmId]/report-wording/` | `/firms/…/report-wording` | The firm's standard report paragraphs and state sentences (admins), one box each, with {placeholders} the app fills in. |
| `app/firms/[firmId]/jobs/[jobId]/visits/[visitId]/daily-log/` | `/firms/…/jobs/…/visits/…/daily-log` | Downloads the visit's Daily Log and Data Sheet as one Word file, or a PDF with `?format=pdf`; `?signoff=<id>` gives that signed copy as it was signed (office, or the visit's own tech; never cached). |
| `app/firms/[firmId]/jobs/[jobId]/visit/photos/` | `/firms/…/jobs/…/visit/photos/new` | Add photo (`add-photo-flow.tsx`): Step 1 of 2: take or pick it (cleaned on the phone, kept full size); Step 2: where on site, work area, the time (the photo's own, or changed with a reason), Save photo. `?where=&area=` fills in a replacement for a deleted photo. The list and Delete or replace are `components/photos-section.tsx` and `components/delete-photo-button.tsx`. |
| `app/firms/[firmId]/jobs/[jobId]/visit/samples/` | `/firms/…/jobs/…/visit/samples/new` | Start a sample (`start-sample-flow.tsx`): Step x of 4-6: type and PCM/TEM → worker for BZ/EX samples (`worker-step.tsx`: pick by initials or New worker) → where → containment size for the first clearance sample in a work area → pump flow and "Calibrated now" (`pump-step.tsx`) → Start pump (`start-summary.tsx`; a field blank has no pump). The list and Stop pump are shared pieces in `components/`. |
| `app/firms/[firmId]/jobs/[jobId]/visit/setup/` | `/firms/…/jobs/…/visit/setup?area=…` | Morning setup for today's visit, per work area, one step at a time: Step 1 of 3 supervisor briefing (one question per screen on day 1; Same / Change on each line on later days), Step 2 of 3 today's scope (`scope-form.tsx`: pick from the list and the removal method; `scope-entry-form.tsx` and `site-material-form.tsx`: enter it on site when the job came with only an address; `scope-change-form.tsx`: the scope change record for something not on the list), Step 3 of 3 pre-work inspection (`crew-screen.tsx`: crew licensed and number of workers; the checklist; `manometer-screen.tsx`; `inspection-review-card.tsx` and authorize; `recheck-form.tsx`: Fix and check again after work is stopped or not authorized yet). `area-done.tsx` is the finish screen. The step comes from what's saved, so the tech comes back to it. |
| `app/firms/[firmId]/jobs/[jobId]/visits/[visitId]/` | `/firms/…/jobs/…/visits/…` | One visit, read-only: the daily report preview. `day-header.tsx` shows the visit details as they'll print (with flags for the reviewer and every edit), or "Visit details missing"; below it the Summary of activities (Time / Activity). `sign-panel.tsx` and `signing.ts`: Review and sign (office). Send signed PDF uses `components/send-signed-copy.tsx`. |
| `app/firms/[firmId]/jobs/[jobId]/visits/[visitId]/details/` | `/firms/…/jobs/…/visits/…/details` | End of day, step 2 of 2: visit details (address, on site from/to, lunch, mileage, expenses; total hours worked out). Opens right after check-out; the tech can come back to fill in or edit (each save is a new version). |
| `app/firms/[firmId]/saves/` | `/firms/…/saves` | Field save report (admins): how many field saves failed and whether the phone was offline. |
| `app/firms/[firmId]/team/` | `/firms/…/team` | A firm's Team page (admins only): invite people, change roles, remove, cancel invitations. Shows when each invitation's link expires (7 days). |
| `app/your-name/` | `/your-name` | Your full name, as it prints on the daily log and under your signature. Asked before your first check-in and before signing; also linked from home. |
| `app/firms/[firmId]/layout.tsx` | Around every firm page: for the office (admins, reviewers) the desktop sidebar and top bar (`components/office-shell.tsx`); techs get the page alone. `sidebar-actions.ts` reloads the sidebar's jobs and the open job's parts on each page change. |
| `app/set-password/` | `/set-password` | Create a password (offered after a sign-in link when someone has none; "Not now" goes home) or change it. Supabase stores it. |
| `app/owner/` | `/owner` | The owner console (the app owner only): customer firms as counts and setup done / not done, create a firm and invite its first admin, invite a new admin, change a firm's status with a reason, the owner log. Never a firm's jobs, clients, people's names or reports. |
| `app/auth/signout/` | `/auth/signout` | Signs you out. |

## Logic (`lib/`)

| Path | What it does |
|---|---|
| `lib/calc/` | Every calculation, so numbers are never typed by hand. |
| `lib/calc/date-groups.ts` | The desktop sidebar's job groups by latest activity (Today, Yesterday, This week, This month, Older; Closed), in the reader's time zone. |
| `lib/calc/time.ts` | Minutes between two clock times (11:10 to 12:36 = 86). |
| `lib/calc/hours.ts` | Total hours on site for the daily report (to − from − lunch). |
| `lib/calc/volume.ts` | Average pump flow and litres of air sampled. |
| `lib/calc/hours-by-tech.ts` | Hours per tech per week for the dashboard, from saved visit details only; visits without details are counted, never estimated. |
| `lib/calc/material-totals.ts` | Adds up a material list per material (floor tile 150 + 600 = 750 SF). |
| `lib/calc/fcc.ts` | Fiber concentration (f/cc) from the fibers counted, with the day's field blank subtracted (CLAUDE.md formula, not the spreadsheet's); "<0.01", "NFO". |
| `lib/calc/sample-result.ts` | Each sample's result on a visit (newest count, its litres, the visit's field blanks) with the working shown, or what's missing (blank not counted, TEM, not counted); final clearance per work area (passes only with enough samples for the containment size and every result below 0.01; flagged when short, no size, or no result). |
| `lib/calc/sample-run.ts` | A sample's minutes, average flow and litres from its start/stop taps, with the working shown ("10:00 → 11:00 = 60 min × 12.0 LPM = 720 L") and the flow-drift flag. |
| `lib/checks/` | Every data check that raises a flag for the reviewer. |
| `lib/checks/flow-drift.ts` | Flags a pre/post pump flow change over the firm's limit. |
| `lib/checks/spoken-text.ts` | Spoken notes: adds what the phone heard to the note box, exactly as heard; when a note counts as spoken. |
| `lib/checks/email.ts` | Cleans up a typed email address and checks it looks valid. |
| `lib/checks/dashboard.ts` | What the dashboard lists under "Needs attention", most urgent first. |
| `lib/checks/job-setup.ts` | Job setup flags: missing NESHAP date, Virginia friable material without DOLI date, unconfirmed materials, no tech. |
| `lib/checks/uuid.ts` | Checks an id in a web address is well formed. |
| `lib/checks/tap-time.ts` | Checks the time a phone says something happened (refuses a clock that's wrong; a typed time can't be before check-in or in the future). |
| `lib/checks/final-clearance.ts` | A PCM final clearance from a day's data sheet (minutes, litres, f/cc, pass/fail, the firm's sample minimum, flags), built on the app's own result and clearance code. Used by the final-clearance skill. |
| `lib/checks/crew.ts` | The crew on a pre-work inspection: reading the number of workers (1-200) and how the crew reads on the summary. |
| `lib/checks/work-status.ts` | Whether work is authorized in a work area: a failing or missing manometer stops work (with containment) until a re-check passes; the words for the visit screen. |
| `lib/checks/pressure.ts` | Manometer pass/fail (-0.020 in. w.c. or more negative passes) and reading a typed value without ever adding a minus sign. |
| `lib/checks/scope.ts` | Today's scope against the material list: on the list, from another work area, not on the list (with what the list has at that place), needs a scope change; which jobs have a list yet; what a new day starts from. |
| `lib/checks/setup-steps.ts` | Which morning setup step a work area is on (briefing → scope → inspection → done), and the words on the visit screen. |
| `lib/checks/quantity.ts` | A typed quantity and its unit: both or neither, never guessed ("1,360" is read; "820,5" is refused). |
| `lib/checks/visit-details.ts` | Visit details: reading typed mileage and expenses ("None", $, thousands commas), the rules (to after from, lunch shorter than the day), total hours and how they were worked out, the reviewer's flags (address changed, times edited vs the taps) and what changed between two versions. |
| `lib/checks/short-text.ts` | A short typed answer (material, where, approved by): required, trimmed, under 200 characters, otherwise kept as typed. |
| `lib/checklists/removal-methods.ts` | The fixed list of removal methods (and "Other"). |
| `lib/checks/briefing.ts` | The supervisor briefing: what a complete set of answers is, the "full containment with no machines" flag, and what changed since the briefing it was carried over from. |
| `lib/checklists/pre-work.ts` | The 9 pre-work inspection items and the report bullet for each tapped item (numbers come from the briefing; untapped items say nothing). |
| `lib/checks/new-job.ts` | The rules for a new job's details (type, client, address, two-letter state), shared by both ways of creating a job. |
| `lib/checks/asbestos-type.ts` | Asbestos type: how "N/A" (not applicable) is recognised and shown; blank means not stated yet. Text is saved as typed. |
| `lib/checks/notices.ts` | Reads the job page's "Needed / Not needed" choice for notifications and permits; "not needed" always needs a reason. |
| `lib/checks/minimums.ts` | Sampling minimums: which version of the firm's minimums applies to a visit, which on-site change overrides one, clearance samples needed by size, each rule's count against what it needs; reading typed minimums. |
| `lib/checks/visit-minimums.ts` | A visit's minimums per work area (today's work, last visit's answer, each rule, the clearance need) and the shortfalls listed at check-out. |
| `lib/checks/worker.ts` | A personal-sample worker as typed: full name, SSN last 4 (a full SSN is refused), initials, the label shown on field screens ("J.C. (worker 2)"), the firm's deletion schedule. |
| `lib/checks/counts.ts` | Reading a typed fiber count (whole or half fibers) and fields counted (100 unless changed). |
| `lib/checks/photo-file.ts` | Photo files: cuts location and every other hidden detail out of a JPEG or PNG without re-drawing it (full size), reads the time taken, and the server's re-check that nothing hidden is left. |
| `lib/checks/samples.ts` | Air samples: reading a typed pump flow and containment size; flags (no calibration, started before calibration, times entered later). |
| `lib/extract/` | Reading a job out of a document, with code only (no AI). Copies what is printed; never guesses. |
| `lib/extract/read-pages.ts` | Reads each PDF page: uses the page's own text, or scans it (Tesseract OCR) if it's a picture. Runs on the server. |
| `lib/extract/text.ts` | Cleans up page text: drops repeated page headers, fixes scanned floor numbers ("1*" → "1st"). |
| `lib/extract/job-fields.ts` | Finds the address, state and job type on page 1. |
| `lib/extract/materials.ts` | Reads the material list out of an uploaded report: picks the survey reader or the paragraph reader by the document's layout. |
| `lib/extract/materials-survey.ts` | The pilot firm's survey layout (Test job G): confirmed ACMs from the summary table, area and location from the sample inventory, categories from the conclusions; no quantities; trace (<1%) samples listed and flagged; summary vs inventory disagreements shown. |
| `lib/extract/materials-paragraphs.ts` | Reports written one paragraph per material (other firms' style): copies content, category, condition and every quantity printed. |
| `lib/extract/us-states.ts` | State names to two-letter codes. |
| `lib/extract/one-line.ts` | Quick job: reads one typed line into address, state, client, job type and material rows (where, work area, typed quantity). Never guesses. |
| `lib/extract/one-line-words.ts` | The words the quick job reader knows: materials, work areas, asbestos and mold words. Add a word here to teach it. |
| `lib/db/` | All reading and saving of data. Screens never talk to the database directly. |
| `lib/db/session.ts` | Who is signed in (or send them to login). |
| `lib/db/memberships.ts` | Which firms you belong to, your role in each, and the "admins only" page check. |
| `lib/db/my-name.ts` | Saves the signed-in person's full name (the database allows only their own). |
| `lib/db/password.ts` | Passwords through Supabase Auth: do I have one, set or change it, sign in with one. |
| `lib/db/sidebar.ts` | The desktop sidebar: every job with its latest activity, and the open job's visits and final report with what's waiting for a signature. |
| `lib/db/owner.ts` | The owner console's reads and writes, all through database functions that check the owner list. |
| `lib/db/team.ts` | A firm's members and invitations: list, invite, cancel, change role, remove. |
| `lib/db/jobs.ts` | Jobs: list, get one, create, notifications, status, delete (admins; also removes the job's files). |
| `lib/db/job-people.ts` | Who is assigned to a job: list, assign, remove. |
| `lib/db/dashboard.ts` | Reads what the dashboard shows: the firm's recent and open visits, visits checked out recently, jobs with what their setup checks need, failed-save count (admins). |
| `lib/db/dashboard-shortfalls.ts` | The sampling shortfalls of visits checked out in the last 7 days, worded by the same check as check-out (`visitShortfallLines`); a visit that can't be checked is listed as such instead of breaking the dashboard. |
| `lib/db/materials.ts` | A job's material list: list, add, set work area, confirm (needs a work area), delete unconfirmed rows. |
| `lib/db/photos.ts` | Reads a visit's photos with 10-minute links to open them; removed photos listed without a link. |
| `lib/db/photo-copy.ts`, `lib/share-file.ts` | "Keep a copy on this phone": the setting (each phone) and keeping the cleaned copy inside the Save photo tap (Android and computers download, iPhone share sheet). `share-file.ts` is the share-or-download helper also used by Send signed PDF. |
| `lib/db/photo-storage.ts`, `photo-upload.ts`, `photo-draft.ts` | Where photos are stored (private bucket: the phone's holding folder `incoming/…`, and the real photos, written only by the server); the phone's upload (and deleting an unsaved one); keeping an unsaved photo on the phone until it saves. |
| `lib/db/field-save-photos.ts` | Saves a photo (after checking the held file has nothing hidden left) or removes one. Called only by the one field-save function. |
| `lib/db/photo-secret.ts` | The only writes made with the Supabase secret key: a checked photo's file and record, deleting photo files, clearing the holding folder at check-out. |
| `lib/db/samples.ts` | Reads the firm's sample types, a visit's air samples, their fiber counts and its containment sizes. |
| `lib/db/field-save-samples.ts` | Saves air samples: start (or a field blank), stop, containment size. Called only by the one field-save function. |
| `lib/db/minimums.ts` | Reads the firm's minimums (every version), a job's today's-work answers and on-site changes; saves a new version of the firm's minimums (admins). |
| `lib/db/field-save-minimums.ts` | Saves today's work in a work area and the IH's on-site changes to a minimum. Called only by the one field-save function. |
| `lib/db/workers.ts` | Reads a job's workers (initials and number only); reveals names and SSN last 4 to reviewers and admins, logging each view first; the view log and the deletion schedule. |
| `lib/db/field-save-workers.ts` | Saves the worker on a personal or excursion sample: picked, or new (checked, encrypted, matched). Called only from the sample save. |
| `lib/db/field-save-counts.ts` | Saves a fiber count (the tech who took the sample, or the reviewer or admin; a recount needs a reason). Called only by the one field-save function. |
| `lib/db/field-save.ts` | **The one function every field save goes through**: checks times, saves, logs the attempt (and earlier failed ones). Safe to retry. |
| `lib/db/field-save-visit.ts`, `field-save-briefing.ts`, `field-save-inspection.ts`, `field-save-recheck.ts`, `field-save-scope.ts`, `field-save-details.ts` | The pieces field-save.ts hands each kind of save to: check in / log / check out, the supervisor briefing, the pre-work inspection, Fix and check again, today's scope and scope changes, and visit details (a new version each time; refused if someone saved a newer one first). `field-save-shared.ts` holds what they share (finding your open visit, the time of an entry). |
| `lib/db/field-save-action.ts` | The server action field screens call to save (checks who is asking, then calls field-save.ts). |
| `lib/db/field-save-types.ts` | What a field screen can ask to save (check in, log entry, check out, briefing, pre-work inspection, Fix and check again) and what it gets back. |
| `lib/db/use-field-save.ts` | Phone side of saving: keeps a failed save on screen for Retry and remembers failures (times only) to report with the next save; with no signal, a live tap goes into "Waiting to send" instead. |
| `lib/db/outbox.ts` | Offline step A: the "Waiting to send" list's rules (which taps can wait, sent in order, stops with no signal, a turned-down entry kept with why). |
| `lib/db/outbox-store.ts` | The phone's side of that list: kept in the browser's storage, watched by the screens, sent through the one save function. |
| `lib/db/use-draft.ts` | Keeps a field form's unsaved answers on the phone, so an interrupted tech comes back to them; deleted on save, check-out and sign-out. |
| `lib/db/visit-details.ts` | Reading a visit's details: every version (oldest first) for one visit, or the latest for many visits (none = no details yet). |
| `lib/db/visit-scope.ts` | Reading today's scope, its items and scope changes; the earlier scope a new day starts from; earlier approvers on the job. |
| `lib/db/visits.ts` | Reading visits and their logs. |
| `lib/db/morning-setup.ts` | Reading briefings and pre-work inspections, the earlier briefing a new one starts from, and the work areas to pick from. |
| `lib/db/save-attempts.ts` | Reading the field save log (admins). |
| `lib/db/documents.ts` | Job documents: save what was read, load a draft, list a job's documents, open links, create a job from a document (all or nothing). |
| `lib/db/document-upload.ts` | Uploads a PDF from the browser straight to the firm's private storage folder. |
| `lib/db/invitations.ts` | Accepts any invitations waiting for your email when you sign in. |
| `components/part-picker.tsx` | Numbered parts to jump to in a multi-part form (answered ones ✓) and Finish later. |
| `components/setup-steps-bar.tsx` | Every part of a work area's morning setup, tappable (briefing, scope, inspection, Fix and check again). |
| `components/visit-quick-actions.tsx` | The visit screen's quick actions at the bottom: Note, Photo, Sample, Check out. |
| `components/fix-problem.tsx` | "Before saving" messages that scroll into view on every failed Save (useProblem). |
| `lib/reports/final-report.ts` | The final report in the firm's layout: the firm's wording filled in, scope table, the description, air sampling, the clearance result, Table I; what blocks signing and what the reviewer should look at. Pure. |
| `lib/checks/report-sentences.ts` | The check on every description sentence: real records only, and no number that isn't in them (spelled-out numbers and times count). |
| `lib/reports/firm-wording.ts` | The firm's report wording: the boxes, their checks, reading it back. |
| `lib/reports/final-report-signed.ts`, `final-report-docx.ts`, `final-report-pdf.ts` | What a signed final report freezes, and the signed copy as Word and PDF (with every signed daily log appended). |
| `lib/db/final-reports.ts` | Reading and saving final reports (every save a new version), the firm's wording, visits left out, the Claude hourly limit, signed copies, signer titles. |
| `lib/reports/signoff.ts` | Signing rules: initials, what blocks signing, signed / changed since signed, the signed date. |
| `lib/db/report-shares.ts` | Notes that a signed copy (daily log or final report) was sent (who, when, how; never to whom) and lists them (office only). |
| `components/send-signed-copy.tsx` | Send signed PDF, shared by daily logs and final reports: the phone's share sheet with the PDF, or download + a new email; notes it was sent (each passes its own action). |
| `lib/db/signoffs.ts`, `lib/db/signoff-secret.ts` | Reading saved signatures and sign-offs; the server-only writes of signatures and sign-offs (secret key). |
| `app/signature/` | `/signature`: set up the signature reviewers and admins sign with (type your name for cursive, or draw it). |
| `lib/reports/daily-log.ts` | The Daily Log as it prints: header lines and Time \| Notes rows, built only from what was recorded on the visit. |
| `lib/reports/data-sheet.ts` | The PCM Data Sheet as it prints: one row per sample, every number worked out by the app; COMMENTS and the key. |
| `lib/reports/daily-log-docx.ts` | Writes the visit's paperwork as one Word file in the firm's layout: the Daily Log, then the landscape Data Sheet (draft mark, Reviewed by, Page x of y). |
| `lib/reports/daily-log-pdf.ts` | The same pages as a PDF (pdfmake with its Roboto font; never fetches anything). A character the font can't print stops the PDF with a message: the Word file still works. `pdf-packages.d.ts` describes the parts of pdfmake and fontkit used. |
| `lib/db/daily-log.ts` | Gathers a visit's records for its Daily Log (after check-out and visit details). |
| `lib/supabase/` | The connection to Supabase (database and sign-in). |
| `lib/supabase/browser.ts` | The Supabase connection used in the browser (only for uploads). |
| `lib/error-alerts.ts`, `instrumentation.ts`, `instrumentation-client.ts` | Crash alerts to Sentry (server and browser), with nothing about people or firms: no user, cookies, headers, typed text or query strings. Off until `NEXT_PUBLIC_SENTRY_DSN` is set. |
| `lib/db/final-report-secret.ts` | The only write of a final report (secret key, after the server's checks). |
| `lib/supabase/secret.ts` | The Supabase connection with the secret key (skips the security rules). Server-only, used only by `lib/db/photo-secret.ts`, `lib/db/signoff-secret.ts` and `lib/db/final-report-secret.ts` (final reports are saved only by the server). |
| `lib/supabase/mailer.ts` | Sends a sign-in email to any address: from the login page the link opens on the same copy of the app (live or your Mac; previews get live links); invitations always open on the live app. |
| `lib/ai/final-report-draft.ts` | Claude (server only) drafts the final report's description from the signed daily logs, and rewords a section on request; every sentence names its records; records are data, never instructions. Worker names and SSN last 4 are never in what's sent. |
| `lib/security/worker-identity.ts` | Encrypts a personal-sample worker's name and SSN last 4 on the server (AES-256-GCM, server secret key) and makes the keyed hash that finds the same worker on a job again. Server-only; values never logged. |
| `lib/env.ts` | Reads the app's settings and stops with a clear message if one is missing, including where sign-in links open (`APP_URL` for this copy, `LIVE_APP_URL` for invitations). |

## Database (`supabase/migrations/`)

| File | What it adds |
|---|---|
| `20261122000001_firms_profiles_memberships.sql` | Firms, people (profiles) and memberships (who belongs to which firm, as admin, reviewer or tech), with security rules so each firm only sees its own data. |
| `20261122000002_lock_rls_auto_enable.sql` | Stops Supabase's built-in "turn on security for new tables" helper from being called through the API (flagged by the Security Advisor). |
| `20261122000003_invitations.sql` | Invitations (who an admin has invited, as what) and the function that adds you to a firm when you sign in with an invited email. |
| `20261122000004_invitations_fk_indexes.sql` | Speed-up indexes for the invitations table. |
| `20261122000005_jobs_assignments_materials.sql` | Jobs, job assignments and material lists. Office (admins, reviewers) see all firm jobs; techs see only jobs assigned to them; techs can add material rows marked "entered by tech" but not confirm them. |
| `20261122000006_job_documents.sql` | Job documents and a private file bucket (one folder per firm), material-row columns for condition, document and page, the "create a job from a document" function (all or nothing), and the rule that a row needs a work area before it can be confirmed. |
| `20261122000008_visits.sql` | Visits (check-in and check-out times, tapped and saved), the visit log (add-only; "entered later" needs a reason), and the save log (admins read it). One open visit per person; a job with visits can't be deleted. |
| `20261122000007_delete_jobs.sql` | Lets a firm's admins delete a job (its assignments, material list and documents go with it) and remove the job's files. |
| `20261122000009_morning_setup.sql` | Supervisor briefings and pre-work inspections (with their tapped checklist items), one of each per work area per visit; add-only. |
| `20261127000011_quick_job.sql` | Quick job: the "quick job" label for material rows, and creating a job, its rows and its tech all or nothing. |
| `20261129000015_air_samples.sql` | Air samples step 1: each firm's sample-type list (seeded with the pilot firm's, and for new firms), air samples (IDs MMDDYY-NN given by the database, unique per job; add-only, a running sample stopped once by its tech), containment size per work area per visit. |
| `20261129000016_sample_counts.sql` | Air samples step 2: fiber counts (PCM only, stopped samples and field blanks; the sample's tech or the firm's reviewer/admin; add-only, a recount needs a reason). |
| `20261129000017_sample_minimums.sql` | Air samples step 3: each firm's sampling minimums as versions (the firms already here start with the pilot defaults, a new firm with none until its admin saves them; admins add versions; a visit uses the version in place when it started), today's work per work area, the IH's on-site changes (today or rest of job, with a reason). All add-only. |
| `20261129000018_worker_identity.sql` | Air samples step 4: job workers (number, initials, match hash), their encrypted identities in their own table (techs add, can't read; reviewers and admins read), the view log, personal and excursion samples name their worker, the firm's deletion schedule and the daily deletion job, jobs record when they were completed. |
| `20261128000014_notices_not_needed.sql` | A job's notifications and permits can be marked "not needed" with a reason (e.g. Residential); empty means needed. Office only. The database stamps who changed it and when. |
| `20261126000010_visit_scope.sql` | Today's scope per work area per visit (picked list rows or typed material + where, with the removal method), scope change records (which add the material to the list as "entered by tech"), the all-or-nothing save functions, and the missing visit_log index. Add-only; a list row in a scope can't be deleted. |

## Tests (`tests/`)

| Path | What it checks |
|---|---|
| `tests/calc/` | The calculations, using real numbers from past jobs. Run with `npm test`. |
| `tests/checks/` | The flags, e.g. a 4.0 → 3.0 LPM flow drop is flagged; -0.019 in. w.c. fails and -0.020 passes; "floor tile and mastic" in Test job G's Mezzanine storage room is flagged because the survey found none there. |
| `tests/checklists/` | Only tapped checklist items become report bullets; nothing tapped means no findings. |
| `tests/db/photo_holding_folder.sql` | Proves photos go into the holding folder only with real-shaped ids, in your own open visit, while you're an active member; the same for seeing a held file. |
| `tests/db/firm_isolation.sql` | Proves one firm can't see another firm's data. Runs against the database and undoes itself. |
| `tests/db/every_table_isolation.sql` | Another firm's admin, reviewer and tech, and someone with no firm, try to read, change, delete and add in every table, and each change and delete rule is asked directly. Takes the list from the database, so a new table is covered or fails the test. Undoes itself. |
| `tests/db/every_function_isolation.sql` | The other half: the same people call every function and try every file folder, and someone signed out reaches nothing. A new function fails the test until it's added. Undoes itself. |
| `tests/db/jobs.sql` | Proves techs see only assigned jobs, can't confirm or fake report rows, firms stay separate, and removed techs lose access. |
| `tests/extract/` | Reading documents. `materials-survey.test.ts` uses a Test job G look-alike (`tests/fixtures/test-job-g-survey.json`: the survey's pages 1-7 with address, firm, people, lab and tenants replaced); `materials.test.ts` uses a fully invented paragraph-style report; plus a small invented PDF. `read-pages.local.test.ts` reads the real Test job G survey only if you point `TEST_JOB_G_PDF` at it (never copied into the repo). |
| `tests/stubs/` | Stand-ins that let tests load server-only files. |
| `tests/e2e/` | Browser tests (Playwright, `npm run e2e`, against a local build: `npm run build`, then `npx next start`). `field-day.spec.mjs` is the dry run's whole day on a new test job each run (office setup, the tech's day at iPhone size with two tabs, a double tap and lost signal, counts, signing the daily log and the final report from the Dashboard), then cancels the job. `sign-in.spec.mjs`: used links, signed-out pages, a wrong password. `every-button.spec.mjs`: every page reachable and every button for the admin and reviewer on a computer and the admin and tech on a phone (fails on any error page, broken link or download, browser error or server failure; skips sign/send/delete-type buttons, which have their own tests; a list of what was pressed goes to OneField-reports/screenshots/every-button). `desktop.spec.mjs`: the office sidebar and top bar. `team.spec.mjs`: remove a member and add them back. `setup-no-signal.spec.mjs`: the whole morning setup with no signal, sent in order afterwards, and a turned-down briefing that holds the rest. `other-firm.spec.mjs`: a second made-up firm's people (made by `second-firm.mjs`) open every Test firm page and download, and send its recorded button requests again: nothing opens or changes. Test people (@example.test) in the Test firm (and Test firm two) only. `helpers.mjs` signs them in; `seed.mjs` makes them; `slow4g.mjs` times screens on slow 4G. |
| `tests/db/documents.sql` | Proves uploads go only into your own firm's folder, techs see only their jobs' documents, a job is created from a document all or nothing, and rows can't be confirmed without a work area. |
| `tests/db/delete_jobs.sql` | Proves only the firm's admin can delete a job, everything attached goes with it, and reviewers, techs and other firms can't. |
| `tests/db/reviewer_visits.sql` | Proves a reviewer assigned to a job does the whole visit (check in, briefing, inspection, Fix and check again, a log line, check out) under the same rules as a tech, can't write into a tech's visit, and an unassigned reviewer can't check in. |
| `tests/db/visits.sql` | Proves only the assigned person can check in and write to their own open visit, log lines can't be changed, one open visit per person, office can read but not write other people's visits, only admins read the save log, and a job with a visit can't be deleted. |
| `tests/db/quick_job.sql` | Proves the office creates a quick job with its rows and tech in one go, rows are labelled quick job and unconfirmed, techs and other firms can't create one, and a refused part saves nothing. |
| `tests/db/air_samples.sql` | Proves new firms get the sample types, IDs are given in order and never reused, a blank has no pump, a sample is stopped once and nothing else changes, nobody deletes, other techs and firms see nothing. |
| `tests/db/sample_counts.sql` | Proves the sample's tech (after check-out too) and the office can count, other techs and firms can't count or see counts, only stopped PCM samples and blanks are counted, a recount needs a reason, counts never change. |
| `tests/db/sample_minimums.sql` | Proves a new firm starts with no minimums, only admins add versions (under their own name, server time), versions never change, techs record today's work and change minimums only on their own open visit with a reason, unassigned techs and other firms see nothing. |
| `tests/db/worker_identity.sql` | Proves techs add workers but can't read identities, only encrypted text is stored, BZ/EX samples name a worker, unassigned techs and other firms see nothing, only admins see the view log and set the schedule, the daily deletion removes only what's due and keeps the samples. |
| `tests/db/notices_not_needed.sql` | Proves the office can mark notifications not needed and clear it, a blank reason is refused, and a tech can't change it. |
| `tests/db/visit_scope.sql` | Proves only the tech writes today's scope into their own open visit, nothing can be edited or deleted, an item is a list row or typed what + where, a row from another job can't be picked, saves are all or nothing and retries save nothing twice, site rows and scope changes land on the list as "entered by tech", the next day's tech can read the earlier scope, firms stay separate, and the visit_log index exists. |
| `tests/db/morning_setup.sql` | Proves only the tech writes morning setup into their own open visit, nothing can be edited or deleted, containment needs its negative air answers, the manometer is a reading or "no manometer" (never both or neither), an inspection saves all or nothing, the next day's tech can read the earlier briefing but not another tech's inspection, and firms stay separate. |
| `tests/db/invitations.sql` | Proves only admins can invite, only the invited email can join, and firms can't see each other's invitations. |

## Supabase settings that live outside the code

- **Email templates** (Authentication → Emails): the "Confirm signup" and "Magic Link"
  emails link to `{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
  (see `docs/launch/sign-in-rules.md`).
- **Redirect URLs** (Authentication → URL Configuration): only `http://localhost:3000/**` and `http://localhost:3000`.
  Never a wildcard in the host (it would let other people's sites receive sign-in links).
- **Site URL** (Authentication → URL Configuration): `https://app.onefields.app`.
- **Email sending** (Authentication → Emails → SMTP): Resend, from `noreply@onefields.app`.
- **Known Security Advisor note:** `claim_my_invitations` is a "security definer"
  function callable by signed-in users on purpose; it only ever uses the caller's own
  verified email.

## Skills and scripts for Claude

| Where | What it does |
|---|---|
| `.claude/skills/final-clearance/` | Drafts a firm's PCM final clearance report (Word) from one visit's field paperwork, for the reviewer to check and sign. Firm details and reports live in `~/Documents/OneField-reports/`, never in this repository (`firm-profile.example.md` shows what to fill in). |
| `scripts/clearance-calc.mjs` | Runs `lib/checks/final-clearance.ts` on a data sheet saved as JSON and prints the numbers; the skill's only source of numbers. |
| `.claude/skills/final-clearance/build-report.mjs` | Builds the draft Word report from the skill's words and the numbers; refuses when the clearance doesn't pass. |

## Claude Code setup (`.claude/`)
| Path | What it is |
|---|---|
| `.claude/settings.json` | Project settings: the Stop hook below. |
| `.claude/hooks/require-green.sh` | Won't let Claude end a reply while the type check or tests fail after code changes (3 tries, then it must say TESTS FAILING). Its memory is in `.claude/state/` (not saved in git). |
| `.claude/agents/spec-checker.md`, `security-checker.md` | Read-only reviewers used at merge time: does the branch match the plan and CLAUDE.md; is it secure. |
| `.claude/skills/ship-feature/` | `/ship-feature`: runs the review routine and stops before the merge to ask the owner. |
| `.claude/skills/final-clearance/`, `supabase/`, `supabase-postgres-best-practices/` | Earlier skills (final clearance stop-gap; Supabase guidance, where CLAUDE.md's migration rule wins). |
