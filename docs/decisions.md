# Product decisions

Every product decision, with the date and the reason, so anyone working on OneField
(in any tool) knows what was decided and why. No real people, clients, firms or job
addresses here: those live only in the owner's private project notes and the database.
Add a line whenever something is decided; mark a line "Replaced" rather than
deleting it when a decision changes.

## Product and platform

- **2026-12-31: Build order: voice notes, then working with no signal, then App Store
  and Google Play apps** (owner, after looking at a home-inspection competitor). Offline
  replaces the 2026-11-18 "offline postponed" line once it's built. The store apps go
  last because Apple turns down apps that are only a website in a wrapper.
- **2026-12-31: Spoken notes.** A Speak button on the visit's "Add to the log" box: the
  phone's own speech-to-text (Apple's on an iPhone, Google's on Android, the same
  service as the keyboard's microphone key) puts what it heard in the box, the tech
  reads and fixes it, then saves. Saved exactly as the tech approved; AI never
  rewrites it. The reviewer sees "Spoken" next to the entry (owner's choice); the
  daily log prints it like a typed note. A note stays "Spoken" while any of what Speak
  added is still in it (any 3 words in a row; fixing a word is checking, not
  retyping); deleting all of it makes it a typed note again. One phrase per tap; the
  note can't be added while the microphone is on; leaving the screen turns it off.
  Where the browser has no speech-to-text, the screen points to the keyboard's
  microphone key (those notes count as typed: the app can't tell). A page opened
  before this update can't save a note until it's reloaded (the note is kept).
- **2026-11-18: Web app, not a native iPhone app.** One Next.js app for the office
  dashboard and the field screens, installable to the phone home screen. Why: no App
  Store review or Apple payment rules, works on Android and laptops, updates ship
  instantly.
- **2027-01-01: Offline step B2: morning setup with no signal.** Once checked in with
  signal, the whole setup works without it: the phone keeps one copy of the setup screen
  (with the visit's: same rules, deleted at check-out and sign-out; it holds what the
  screen shows, supervisor names and the material list included), works out the next step
  itself, and puts the briefing, today's scope, scope changes, the inspection and
  re-checks in "Waiting to send". **"Authorize work" may be tapped with no signal (owner's
  choice)**, only on a passing reading or with no containment: it shows "authorized on
  this phone, not sent yet" in amber, never as saved, and the server checks it again when
  it arrives. Why: a crew in a basement can't wait for signal. Known limit: if the server
  turns it down, work may already have started; the phone then shows "Work isn't
  authorized" in red, and the office learns of it only once the phone has signal. An entry
  that builds on a turned-down one is held behind it (one thing to fix, not three), and so
  is the check-out, because a closed visit takes no more entries. A check-in that had no
  signal itself still has to be sent before setup opens. No database change.
- **2027-01-01: Security headers on every page (from the security review).** The app
  sends X-Frame-Options: DENY and Content-Security-Policy: frame-ancestors 'none' (it
  can't be put in a frame, so a Sign or Authorize button can't be clickjacked),
  X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin (firm
  ids in the path don't leak to other sites), and Permissions-Policy: geolocation=()
  (the browser refuses location, matching the no-location rule). Set in next.config.ts.
  HSTS comes from Vercel. A full script-src CSP needs per-request nonces (Next renders
  inline scripts) and is left for later; frame-ancestors is the clickjacking fix. Also:
  the reviewer's "change this section" request to the AI is now escaped like the field
  records, so it can't forge a prompt tag (defence in depth; a reviewer still signs).
- **2027-01-01: Test people get passwords, for testing by hand (e.g. Cowork).** The
  four @example.test people of the Test firm get a random password each
  (`scripts/set-test-passwords.mjs`), saved only in .env.local on the owner's Mac
  (E2E_PASSWORD_ADMIN, _REVIEWER, _TECH1, _TECH2), never printed, never in the repo or
  chat. The owner types them in; the tester never does. Running the script again gives
  new ones. Test people only: the script refuses any other email.
- **2026-12-31: Offline step B: today's visit opens with no signal.** A service worker
  (public/sw.js, no new package) keeps the app's own files and a copy of the visit
  you're checked in to and its Start a sample screen, so they open with no signal,
  with a banner "No signal: showing what was loaded at …"; the step A taps work there;
  the screen reloads fresh when signal comes back. Owner's choice, changing the "never
  cache firm data" rule for this one case: only pages that mark themselves as today's
  open visit; another job's copy is dropped; ignored after a day; deleted at check-out
  and sign-out; worker initials only (as on screen), never names or SSN digits; office
  pages and reports are never kept; with signal every screen comes fresh from the
  server. A screen never opened with signal shows a plain "No signal" page. Also an app
  manifest (opens from the home screen like an app). Morning setup with no signal is
  step B2; photos step C.
- **2026-12-31: Offline step A: live taps wait on the phone.** With no signal, check
  in, log notes (typed or spoken), Start pump, Stop pump, check out and a clearance
  containment size go into a "Waiting to send" list on the phone, shown in amber
  ("kept on this phone, not saved yet"), never as "Saved". They're sent by themselves,
  in the order tapped, when the phone says signal is back, when the app is opened
  again, or on "Send now" (never on a timer), each with its tap time and the id made on
  the phone (nothing saves twice; the database already keeps both the tap time and
  the time it was saved). One the server turns down shows why, with what was typed,
  until the tech removes it. Only the person who tapped an entry can send it. A pump
  started with no signal gets its sample ID (MMDDYY-NN) from the database when it's
  sent (owner's choice: no clash between two phones; the cassette is labeled then) and
  can be stopped while waiting. A personal sample for a new worker still needs signal
  (no worker data on the phone). Sign-out is blocked while anything waits. With a
  check-in waiting, the screen offers the log and check-out; morning setup, samples
  and photos open once it's sent (step B: screens open with no signal; step C: photos
  later). Replaces the 2026-11-18 "offline postponed" line.
- **2026-11-18: Offline mode postponed.** (Replaced 2026-12-31 by offline step A.) The app needs a connection for now. Every
  save attempt is logged; failed saves stay on screen with "Not saved, tap to retry".
  Decide on offline sync after 15–20 real site visits. Why: offline sync is the
  hardest part to build; measure first whether field saves actually fail.
- **2026-11-18: AI report drafting comes early**, tested on the pilot firm's past jobs
  before field screens are used on site.
- **2026-11-18: Build asbestos project monitoring end to end first**, then mold
  assessment.
- **2026-11-22: The app lives at app.onefields.app.** The bare domain is kept for a
  future marketing site and forwards to the app for now.

- **2026-11-28: Brand colour is burnt orange #BE5103.** Buttons use it with white text
  (4.8:1); links and small orange text use the darker #953F02, because #BE5103 is
  too light for text on the page. "Passed / done" is green and "flagged for the
  reviewer" is gold, never orange; "not saved" and delete are red. Why: the owner's
  choice of brand colour; flags must stand out from the brand (field rule 5). A
  test (tests/components/theme-contrast.test.ts) checks every pair is readable.

- **2026-12-25: The logo ("Twist in the lens") goes into the app.** The wordmark
  replaces the plain "OneField" text in the headers; the loading spinner shows beside
  longer waits (Claude drafting, reading a document or photo, getting a PDF, showing
  worker names); quick saves keep their "Saving…" words. Colors stay the burnt orange
  of app/globals.css (the logo README uses the same). Why: the owner's brand files,
  Dec 25; spinners on sub-second saves would only flicker.

- **2026-12-25: Sample IDs are unique across the firm for the day** (owner, after the
  Job F replay), not only within a job: two jobs on the same day no longer both print
  122526-01 on lab paperwork. Numbering continues from the firm's highest number that
  day. Samples saved before the change keep their IDs.
- **2026-12-25: A removal method for drywall and plaster**: "Cut out in sections, hand
  tools (drywall, plaster)". Why: the Job F replay (ceiling drywall) had to use "Other".
- **2026-12-25: Customers are onboarded by the app owner (concierge).** The owner
  creates each firm in the owner console and invites its first admin; the firm's admin
  invites their own reviewers and techs. Being the app owner is a separate list that
  only a migration adds to, never a firm role: the firm-data rules never look at it,
  and the owner sees a firm's data only when that firm's admin invites them (support
  access, removed after). The console shows counts and setup done / not done; an email
  only for an admin invitation still waiting. Every owner action goes in an add-only
  owner log. Why: few firms, heavy setup per firm, legal records; agent reviews of the
  plan (owner's request).
- **2026-12-25: Firms have a status** (pilot, active, suspended, leaving, test). Stored
  and shown now; it doesn't lock anyone out yet (that comes with billing). Nothing is
  ever deleted; a firm that leaves gets its full export. "Test" firms aren't billed or
  counted. Why: adding the column later means revisiting every rule.
- **2026-12-25: Invitations expire after 7 days**, and a firm can't lose its last
  admin (the database refuses it, even two admins removing each other at once). An
  expired invitation shows on the Team page; inviting again sends a new link. Why: an
  old admin invitation is the riskiest kind; a firm with no admin can't run itself.
- **2026-12-25: The login rate limit is Supabase's own** limit on sign-in emails (the
  app shows "too many emails, try again in a few minutes"). Owner's choice. No extra
  limit on the owner console.

- **2026-12-25: Passwords, as well as sign-in links.** After a link sign-in, someone
  with no password is offered "Create a password" ("Not now" allowed, asked again next
  link sign-in; everyone, techs too). The login page takes email + password; a link is
  the way back in when a password is forgotten. Supabase Auth stores and checks
  passwords (minimum 10 characters, leaked password protection on). Replaces the
  2026-11-26 rule "sign-in links only". Why: office people on a computer shouldn't wait
  for an email every time.
- **2026-12-25: A count equal to the field blank is a clean result, not "below the
  blank".** Only fewer fibers per field than the blank is flagged (and stops a clearance
  letter). Why: the Job F replay's 0/100 on a clean blank was flagged, which would have
  blocked every clean clearance.

- **2026-12-25: Each person enters their own full name** on a "Your name" screen (from
  home). It's asked before the first check-in (the daily log names the Industrial
  Hygienist) and before signing (it goes under the signature). Nobody's name is set
  for them. Why: no screen saved a name, so a new person couldn't make a daily log or
  sign (the messages pointed to a Team page that has no name box).

- **2026-12-27: Every page and button is pressed before every merge** (owner, after the
  Team page broke). `npm run e2e` includes a test that opens every page each role can
  reach (admin, reviewer on a computer; admin, tech on a phone) and presses every button
  on the firm's pages and a test job made for the run, failing on any error. Buttons
  that sign, delete or remove are pressed by their own tests that undo themselves; ones
  that send mail, spend AI credits or make a new settings version aren't pressed yet.
  Part of the review routine (CLAUDE.md step 2, /ship-feature).
- **2026-12-27: Removed team members stay, by name, for the firm's admins.** A removed
  person's records and every signed copy (signer name and titles frozen at signing)
  stay. The firm's admins see a removed member's name and email on the Team page, marked
  Removed, with Add back (migration 20261228000039); reviewers, techs and other firms
  don't, and the removed person sees nothing of the firm. Why: owner, to keep past
  members' details for reports and to re-add them.
- **2026-12-27: Office pages on a computer get a sidebar and a top bar** (owner, in the
  style of a tool the owner likes; OneField orange kept). Sidebar: Dashboard, Jobs, Team
  (admins), every job grouped by its latest activity (Today, Yesterday, This week, This
  month, Older; complete and cancelled jobs folded under Closed), the open job broken
  down into its visits by date, its final report and materials, an orange dot on what's
  waiting for a signature; Settings (admins); the account at the bottom. Top bar: hide
  the sidebar, where you are (starting at the Dashboard when opened from it), search
  jobs (Cmd/Ctrl+K). The "← back" links are hidden on a computer. Phones, tablets under
  1024 px and techs see no change. Why: the owner wants each job broken down on the
  side and grouped by date.
- **2026-12-27: The Dashboard lists final reports to sign, and nothing of cancelled
  jobs.** A job's final report with a description written shows "Sign the final report"
  (never signed) or "Sign the final report again" (changed since it was signed), opening
  the report's Sign panel; if something stops signing, the item says what and opens the
  report's top. Cancelled jobs get no Needs attention items (their hours still count).
  Why: owner's yes to the plan, 2026-12-27; a reviewer shouldn't have to hunt for a
  report waiting on them, and a cancelled job takes no more work.
- **2026-12-26: Needs attention items open the exact spot** (the Sign panel, the daily
  log part, visit details, sampling minimums, the job's setup checks), outlined; "Sign
  the daily log" appears only when the log can be signed, else the reason. Why: the owner
  had to hunt for what an item meant.

- **2026-12-26: The app says "OneField", never "Claude"** (owner). "(AI)" is added where it
  tells a reviewer that AI wrote the text: the draft button, "OneField's version (AI, not
  saved yet)", the version history ("had OneField (AI) draft the description") and the
  job page. Why: one name for the product; reviewers still see what AI wrote.

- **2026-12-26: A "Cancelled" job status.** A job with visits can't be deleted (field
  work is never deleted), so an admin cancels it with a reason; who and when are set by
  the database. Its records stay; it takes no new visits, leaves the techs' home screens
  and the Dashboard's setup checks. "Restore" puts it back to Active. Why: the delete
  section promised it; jobs that stop after field work had no way out.

## Trust and accuracy

- **AI drafts prose only.** Every number comes from stored data; a credentialed
  reviewer signs every report before it reaches a client.
- **AI never adds findings or corrects field data.** Inspection bullets come only from
  checklist items the tech tapped; anything doubtful becomes a flag for the reviewer.
- **Numbers are calculated, never typed** (minutes, volume, f/cc, total hours). Raw
  entries are stored as entered.
- **No fallbacks.** A missing value is never filled in with a default; it is flagged.
- **2026-11-22: Reading documents: code first, AI as a check.** When a job is started
  from an inspection report or work plan, the app's own code reads it (the PDF's text,
  or free OCR for scans) and copies only what is printed. Step 2 (not built yet): the
  AI reads the same document and labels each row "agrees", "disagrees" or "found only
  by AI"; it never changes a row itself, and code checks that every number the AI
  gives appears on the page it cites. Why: free, nothing leaves our servers for the
  first pass, and the AI can't silently invent a quantity.
- **2026-11-22: Every material row is confirmed by a reviewer**, with a link to the
  page it came from, and needs a work area before it can be confirmed.

- **2026-11-22: Admins can delete a job that never happened.** They type "delete" to
  confirm; the job's material list, documents and assignments go with it. Once visits
  exist, a job with any recorded field work can't be deleted (field data is never
  deleted); such a job will be marked cancelled instead. Why: clean up jobs entered by
  mistake without risking real records.

- **2026-12-13: Final report: hybrid (code for facts, AI for the description).**
  Code builds the tables, every number, pass/fail and the firm's standard paragraphs
  (locked in the editor). Claude writes only the description sections, from the
  signed daily logs, and every sentence names the records it came from. Code checks
  each sentence: a sentence naming an unknown record, or with a number that isn't in
  the records it names, shows red and the report can't be signed until it's fixed.
  Why: the owner's test (invented Test job F, 3 runs): the code-only text was
  accurate but read like a pasted log; the AI text was correct, invented nothing and
  covered every problem, for about 5 cents and 20 seconds a report.
- **2026-12-13: Editing the final report.** Anyone on the job (techs too) can edit the
  text before signing, one box per section, and can type a request to Claude
  ("shorten this", "put the manometer problem first"); Claude rewords but never adds
  a fact, and the change is shown before it's kept. Nobody types a number the
  records don't have: add a note to the visit first. A wrong record is fixed in the
  visit (add-only correction with a reason), then the section is redrafted. Every
  version is kept (Claude's draft, each edit, each Claude change: who and when).
  Only a reviewer or admin signs; export (Word, PDF, Send) is of the signed copy.
  Why: the owner wants whoever finishes the report to fix it in the app, while the
  report never says something the records don't.
- **2026-12-25: Crash alerts with Sentry (owner, "yes, Sentry").** Errors on the live app
  go to Sentry, which emails the owner. Nothing about people or firms is sent: no user,
  cookies, headers, request bodies, typed text or query strings; only the error, where
  in the code, and page paths. Off until the owner adds the key. Why: a crash on site
  must not be silent before real data.
- **2026-12-25: Safety fixes before the first field day.** A removed tech loses access to
  everything, also their own past records; final reports are saved by the server only;
  a retried save never drops an edit; the clearance minimum is one number at any size
  when the firm sets one number; clearance is judged per work area; notices and permits
  print on the final report. The signed data sheet now lists pump-calibration flags, so
  daily logs signed before this show "changed since signed" and are signed again once
  (all of them test data so far). Why: the whole-codebase reviews.
- **2026-12-14: Sending a signed final report.** Like a daily log: reviewers and admins
  tap "Send signed PDF" (the phone's share sheet, or on a computer a download and a new
  email with the subject filled in); OneField notes who sent which signed copy, how and
  when, never to whom; techs see the signed copies but don't send. Why: the planning
  chat's step 3 (Dec 13 order).
- **2026-12-13: Claude Code can't end a reply with failing tests.** A Stop hook runs the
  type check and unit tests whenever code changed and sends Claude back to fix them (3
  tries, then it must tell the owner TESTS FAILING). /ship-feature runs the review
  routine and stops before the merge; read-only spec-checker and security-checker help
  at merge time. CLAUDE.md gained "Coding discipline" (surgical changes, simplicity,
  think first, proof before done). Why: the planning chat's agentic setup (step 2 of the
  Dec 13 order); nothing is called done without proof.
- **2026-12-13: A copy of each field photo on the tech's phone.** "Keep a copy on this
  phone" is on by default and can be turned off on each phone. Phones let a web page save
  a file only from the person's own tap, so the copy starts inside the "Save photo" tap:
  Android downloads it; iPhone opens the share sheet and the tech taps Save Image (Apple's
  button; the app can't tap it). The copy is the cleaned one (no location); the photo
  saves to OneField either way. Why: the owner wants a backup on the phone in case
  something happens and a photo has to be uploaded again.
- **2026-12-13: Photo holding folder, tighter; photo cleaning tightened.** A held photo's
  path must use real-shaped ids, and only an active member of the firm, in their own
  open visit, can upload, see or delete held photos; removing someone deletes the
  photos they had uploaded but not saved. The phone's cleaning and the server's check
  keep only what a picture needs (see lib/checks/photo-file.ts). Why: the owner's photo
  and storage audits; GPS or other hidden details must never be stored, even from a
  crafted file.
- **2026-12-13: Leaving a visit out of the final report.** A visit with no work
  recorded (a cancelled trip, a test) has no daily log and can't be deleted, so a
  reviewer or admin marks it "not part of the final report" with a reason, or puts it
  back. The visit never changes; every decision is kept (who, when, why). Techs see
  the decision but don't make it. Why: otherwise one empty visit blocks the report
  forever (owner's choice "a").

## Field work

- **2026-11-28: Two final clearance job types, "Asbestos final clearance (PCM) (VA)"
  and "(MD)"**, listed right after asbestos project monitoring. Owner chose two
  separate types over one type that follows the State box; a type that disagrees with
  the job's state is flagged for the office (not blocked). They get the same notice
  checks as monitoring (NESHAP, DOLI for Virginia friable) and the notices section.
  Quick job drafts a clearance type only when the line says asbestos, "clearance" and
  VA or MD; otherwise the office picks. What a clearance job does differently in the
  field (sample counts, clearance letter) comes later.
- **2026-11-18: Day 1 starts with a full supervisor briefing**, because the
  contractor's work plan is usually not provided. Later days start from the previous
  day's answers; the IH confirms or changes each, and changes go in the log.
- **2026-11-18: Air-sample minimums are firm settings**, checked before a day can be
  closed. The IH chooses counts and locations; the app only flags shortfalls.
- **2026-11-18: Notification dates and permit numbers are recorded on each job**
  (NESHAP/DEQ, and DOLI when friable material is removed), and a missing one is
  flagged before the job goes live.
- **2026-11-22: No location tracking.** The app never asks for the phone's location;
  GPS data is stripped from every photo. Why: 1099 techs use personal phones.
- **2026-11-22: Visit times come from taps on the phone.** Check-in, check-out and each
  log line keep the moment the button was pressed and, separately, when the server
  received it, so a save retried later keeps the real time. A phone clock more than
  2 minutes ahead is refused. Anything typed afterwards is marked "entered later"
  with a reason and can't be earlier than check-in.
- **2026-11-22: Log entries can't be edited or deleted**, and a person can be checked
  in at only one job at a time. (Corrections after submission will go to an audit
  log.) The office can read visits but never write into a tech's log.
- **2026-11-22: Measuring failed saves.** Every field save attempt is logged; a save
  that never reached the server is remembered on the phone (times and ids only, never
  what was typed) and reported with the next save that works. Admins see the "Field
  save report".
- **2026-11-22: Morning setup is one briefing and one pre-work inspection per work
  area per visit.** A visit that covers two floors gets one of each per floor. Why:
  the Test job A records show one visit spanning two work areas, each with its own
  setup and pressure reading. (Test job A was retired on 2026-11-28; the rule stays,
  since one visit can still cover several work areas.)
- **2026-11-22: Later days start from the latest briefing for the same job and work
  area**, even if another tech gave it. Each line (supervisor, containment, negative
  air, respirators and PPE, personal samples) must be tapped Same or Change before
  saving; what changed is worked out by comparing the two briefings, never typed.
  Techs assigned to a job can read its earlier briefings for this, but not other
  techs' inspections. Why: the IH confirms or changes each answer, and the record of
  changes can't drift from the answers.
- **2026-11-29: Pre-work checklist additions (IH field changes step 1).** Every new
  inspection starts with the crew: licensed yes/no (a "no" is flagged for the reviewer,
  not blocked) and the number of workers (1-200, typed, never pre-filled). The setup
  is one tap per box: decon unit, signage, sealing of windows, vents, ducts, light
  fixtures and sprinkler heads, negative air machines, exhaust. These replace "Decon
  unit built, with signage" and "Negative air installed and exhausting" (owner's
  choice: each bullet says one thing); inspections saved before keep their old
  bullets. No pre-fill table: the tech taps what's there each job. Why: the pilot
  firm's IH, 2026-11-28; owner's answers 2026-11-29 (crew licensed yes/no only).
- **2026-11-22: The pre-work checklist is 9 fixed items** (Replaced 2026-11-29 by the
  16 boxes above) (the pilot firm's, taken from
  the Test job B daily log), with firm-editable lists later. Only tapped items are
  stored and become report bullets; each is OK or Problem (a problem needs a note).
  Numbers in a bullet (machine count, respirator type) come from the briefing. The
  bullet says "poly sheeting", not "6-mil poly", because the thickness isn't recorded.
- **2026-11-22: The manometer is a reading stored as typed, or "No manometer on site"**,
  one or the other. Pass/fail (-0.020 in. w.c. or more negative) is calculated and
  never stored. A positive reading is never given a minus sign by the app: the tech is
  asked "did you mean negative?" and must tick that it really is positive.
- **2026-11-29: Final clearance reports as a Claude skill first.** Before the app
  builds reports, a skill (`.claude/skills/final-clearance`) drafts the firm's PCM
  final clearance in its Word layout from the field paperwork, so the IH and reviewer
  can judge the report early. Its numbers come only from the app's tested
  calculations (`scripts/clearance-calc.mjs`); the tech's rows are confirmed before
  anything is worked out; any stop flag means no letter; the draft is unsigned and
  marked "not for the client". Firm wording and reports stay outside the repository.
  Why: owner's request, to test the report with the IH before building it in the app.
- **2026-11-29: Reviewers do field visits too (IH field changes step 3).** Anyone in
  the firm assigned to a job (tech, reviewer or admin) can check in and do the whole
  visit under the same rules; nobody unassigned can. Screens say "Assigned people"
  and "Hours by person", and the assign list shows each person's role. The drawn
  signature moves to the reviewer sign-off feature, where it's used. Why: the pilot
  firm's IH, 2026-11-28; owner's answers 2026-11-29.
- **2026-11-29: A failing manometer stops work (IH field changes step 2).** With
  containment, work is authorized only on a passing reading (-0.020 in. w.c. or more
  negative). A failing reading or "no manometer on site" saves as "work stopped"
  (the reason is worked out from the reading); the visit screen shows it until a
  "Fix and check again" passes: the tech records what caused it, what was fixed and a
  new reading; a passing one can authorize work, every attempt is kept for the
  reviewer. The same screen authorizes work after any other "not yet". Without
  containment no reading is asked. Enforced by the database (migration
  20261129000021). A problem checklist item still only flags. Replaces the line below
  for the manometer only. Why: the pilot firm's IH, 2026-11-28; owner's answers
  2026-11-29 ("no manometer" also blocks).
- **2026-12-12: The IH confirmed what stops work.** "No manometer on site" stops
  work (as built). A problem checklist item does not stop work; it's flagged for the
  reviewer (as built). The hourly manometer readings in the timed checks (not built
  yet) flag a failing reading for the reviewer and don't stop work: only the pre-work
  reading and its re-checks decide authorization. Why: the pilot firm's IH,
  2026-12-12: an hourly reading is "not a strong check".
- **2026-11-22: The tech authorizes work to start, or records "not yet" with a reason.**
  A failing reading or a problem item doesn't block authorization; it's flagged for
  the reviewer. Why: the IH makes the call on site. (Replaced 2026-11-29 for the
  manometer: see above.)
- **2026-11-22: Scope for the day** (picking materials from the list, shown on the
  Briefing mockup) is the next step, separate from the briefing. Replaced by the
  2026-11-26 entries below.
- **2026-11-26: Morning setup is three steps per work area**: Step 1 of 3 supervisor
  briefing, 2 of 3 today's scope, 3 of 3 pre-work inspection. Today's scope is not
  required: the tech can skip it and add it later (the visit screen says it's missing).
  Why: on some days the scope isn't known before work starts.
- **2026-11-26: Today's scope is picked from the work area's material list**, with a
  removal method from a fixed list (wet scraping with hand tools; mastic remover + floor
  buffer; chipping hammer; removed whole; glove bag; other with a few words), to confirm
  with the pilot firm's IH. Later days start from the last scope for that work area
  (any tech). Whether an item is on the list is worked out each time, never stored.
- **2026-11-26: Anything not on the work area's list is flagged, not blocked.** The
  tech types what and where; the screen shows what the list has at that place (same
  room or suite number) and a similar material listed elsewhere. A row picked from
  another work area is flagged the same way. Each needs a scope change record (what,
  where, approved by, tested or assumed); saving one adds the material to the work
  area's list as "entered by tech" for the reviewer to confirm. The mockup locked the
  final visual until the change was recorded; we flag instead (flags warn, they don't
  block).
- **2026-11-26: A job with no list yet** (no rows from a document or the office, and
  none confirmed) gets the "enter scope" screen: source once (supervisor briefing,
  contractor work plan, client email, seen on site), then one row per material. Rows go
  on the list as "entered by tech" and straight into today's scope. Once the reviewer
  confirms rows, anything new is a scope change. Techs add rows only this way (the
  job page's tech form was removed: one way to do it).
- **2026-11-26: Unsaved answers are kept on the phone** until the server confirms the
  save, so a tech who is interrupted comes back to the same screen with their answers.
  Deleted on save, check-out and sign-out; ignored after a day. This widens the
  2026-11-22 "times and ids only" rule, which still applies to the failed-save report.
- **2026-11-22: The tech fills in visit details** at the end of each visit (address
  prefilled and correctable, on-site from/to prefilled from check-in/out, lunch,
  mileage, expenses); total hours are calculated.
- **2026-11-22: A job can start with only an address.** The tech enters the scope on
  site with its source; the reviewer confirms those rows before reports are signed.
- **2026-11-22: Every visit produces a daily report in the firm's own template** (Word
  and PDF) plus a PCM data sheet (Excel and PDF); the final report compiles them.

## How we build

- **2026-11-23: UX rules for every screen.** The owner's UX guidelines (20 laws) live in
  `docs/ux-guidelines.md`; CLAUDE.md adds field-screen rules for gloved hands, sun glare
  and weak signal (60 pt targets, 17 pt text, step x of y, resume where you left off,
  flags in color plus icon plus words). Four deliberate exceptions to the guidelines:
  no optimistic "Saved" for field records, flags warn instead of block, the visit log
  stays add-only (no undo), and confirmations stay for deleting, signing and
  authorizing. Why: techs work in PPE on site, and field records are a legal record.

- **2026-11-27: End of day (built).** Check out is step 1 of 2; step 2 is "Visit
  details", the daily report header: job address (from the job, correctable), on site
  from/to (from the check-in and check-out taps, editable), lunch (No lunch / 30 / 60 /
  Other), mileage and expenses (a number or a tapped "None"; blank is never "none"),
  and total hours = to − from − lunch, worked out on screen, never typed. Saving lands
  on the daily report preview (header + Summary of activities). The reviewer is shown
  an edited address, a from/to that differs from the taps, and every later edit.
- **2026-11-27: The tech can edit visit details after saving; edits never overwrite.**
  Each save is a new version; the latest one counts and the earlier ones stay, listed
  for the reviewer as "Edited <time>: Mileage: None → 42". Only the tech who made the
  visit can save its details, and only after check-out. The report date is the
  check-in day in the phone's time zone. Why: techs fix their own mistakes, and the
  record still shows what changed and when.
- **2026-11-27: Quick job (built).** The office types the job in one line (e.g. "remove
  stucco on exterior wall, <address> for <client>") and plain code (no AI) drafts it:
  address, state, client, job type (asbestos or mold, from the words), and one row per
  material with where it is, its work area and any quantity typed with a unit. Anything
  not recognised is left empty with a "!"; nothing is saved until the office checks it
  and taps Create job. The job, its rows and the tech (optional) are saved all or
  nothing. Rows are labelled "Quick job (typed by the office)", keep the typed line as
  their source, and stay unconfirmed. Every row needs a work area (the tech picks scope
  by work area). Why: assigning a job should take one line, without the app guessing.
- **2026-11-27: Waiting on the pilot firm** before building: the usual removal method
  per material (to pre-tap in today's scope) and the usual setup per material and method
  (to pre-fill the briefing and checklist), and what "gauges" means for a job setup.
  Values come from the firm, never invented.
- **2026-11-26: Field screens follow the field rules everywhere**: 60 px targets with
  12 px gaps, 17 px text, the main action pinned full width at the bottom (other choices
  at the end of the page), big toggles instead of tick boxes, one question per screen on
  day 1, flags in color + icon + words, "Saved at 6:42" only after the server confirms,
  and a finish screen for each work area. Office screens keep their sizes.
- **2026-11-26: Name the link when a query pulls in a related table that links twice.**
  Several tables link to visits (and to each other) both by firm and by job. A query
  that pulls in a related table must name the link, e.g.
  `visit_log!visit_log_visit_id_firm_id_fkey(count)`, or the database refuses it and the
  page crashes (the job page did on 2026-11-22). New code reads such tables one at a
  time instead.

- **2026-11-22: Code, tests and docs never contain real names or addresses.** Test
  files keep real times, flows and counts with invented names.
- **2026-11-22: One conversation per feature.** A fresh session reads CLAUDE.md,
  `docs/structure.md` and this file instead of a long chat history.
- **Planned: preview before going live.** Before the pilot firm enters real data, each
  feature goes to a separate branch with its own Vercel preview link first.
- **Planned before real data:** move Supabase and Vercel to paid plans; work through
  `docs/launch/launch-checklist.md`.
- **2026-11-26: Never store a full Social Security number.** At most the last 4 digits,
  on personal-sample worker records. Why: a full SSN is the most damaging thing a leak
  could expose, and the reports don't need it.
- **2026-11-26: Records are never deleted on a timer.** A firm that leaves gets a full
  export (reports, data sheets, photos, raw data); a read-only copy is kept 90 days,
  then deleted only if the firm asks in writing. Why: OSHA requires asbestos exposure
  records to be kept at least 30 years, and firms will rely on OneField to hold them.
- **2026-11-26: No automatic sign-out for now.** Sessions last until the person signs
  out; an admin removing someone cuts their data access at once. Why: techs on site
  shouldn't be signed out mid-job; removal covers lost phones.
- **2026-11-28: An asbestos job that says neither "monitoring" nor "clearance" is
  drafted as project monitoring** (quick job and uploaded documents); the office can
  change it before creating the job. Both words → the office picks. Why: owner's
  choice; monitoring is the common case. (Raised by /code-review.)
- **2026-11-29: How air samples are recorded (step 1).** Sample IDs (MMDDYY-NN) are
  given by the database, one at a time per job, for the phone's local date: a tech
  can't see other techs' samples, so the phone can't know the next number. Minutes
  come from the phone's local clock times, like the paper sheet (11:10 → 12:36 = 86).
  A sample is add-only: its tech stops it once (post flow + Stop pump); nothing else
  changes. Check-out warns about pumps still running. The flow-drift limit is the
  pilot firm's 5% until the minimums step makes it a firm setting. Why: legal record,
  same rules as the visit log; matches how the sheets are filled in.
- **2026-11-29: Personal samples and worker identity (air samples step 4).** A
  personal (BZ) or excursion (EX) sample names its worker. A new worker's full name
  and SSN last 4 are encrypted on the server (AES-256-GCM, server secret key; the
  database holds only encrypted text) and stored in their own table: techs add them
  but can't read them back; reviewers and admins can, and every view is logged
  (admins see the log). A full SSN is refused. The same name and last 4 typed again
  on the job finds the same worker (keyed hash, per job). Field screens show
  initials and the worker's number ("J.C. (worker 2)"): owner's choice, a small
  exception to "hidden after entry". Unsaved entries stay on the phone like other
  fields (owner's choice), cleared on save, check-out and sign-out, and a typed
  worker is dropped after 24 hours. The firm sets the deletion schedule (months
  after a job is completed; none set = nothing deleted); a daily job deletes due
  identities and keeps the samples. Each worker with a personal sample needs the
  firm's excursion minimum. Samples saved before this change keep no worker (still
  valid; new BZ/EX must name one). Why: owner's answers, 2026-11-29; CLAUDE.md
  Security; /code-review.
- **2026-11-29: At most 10 new workers per tech per job in any 24 hours.** Picking
  a worker from the job's list never counts and is never blocked; at the limit any
  typed worker is refused, even one that would match (otherwise the answer would
  confirm a guess); each tech has their own count; the refusal is in plain words
  and logged as a failed save. A worker saved for a sample whose own save then fails
  still counts (the two are separate saves; accepted for now). Enforced by the database (migration 20261129000019). Fixed for every
  firm, not a firm setting. Why: the match check let a tech confirm a guessed SSN
  last 4 by trying values; the cap makes that take years and leaves every wrong
  guess visible as a worker (step 4 /security-review; owner's yes).
- **2026-12-12: Reviewer sign-off.** Reviewers and admins sign a visit's daily log
  and data sheet with a saved signature (drawn, or typed and written in cursive),
  reused with one tap after "Sign as (name)?". Signing freezes a copy: the download is
  that signed copy ("Reviewed by: initials", the signature, the date, no draft mark);
  a later change shows "Changed since signed: sign again", and every sign-off is kept.
  A log can't be signed while anything is missing (samples not counted, results not
  worked out, TEM not back, any listed problem). The server alone writes signatures
  and sign-offs (secret key, lib/db/signoff-secret.ts); the database checks the role,
  the check-out and that the signature is the signer's. Why: owner, 2026-12-12.
- **2026-12-13: Installable app without the App Store, built last.** A home-screen app
  (icon, full screen, sign-in with a 6-digit email code), not TestFlight or the App
  Store, after the program is finished and field-tested (`docs/build-plan.md`). Why:
  owner wants techs to install it like an app; free, instant updates, works on
  Android; finishing the program comes first.
- **2026-12-13: PDF, and sending a signed copy.** Every visit downloads as a PDF too,
  the same pages as the Word file (draft until signed). "Send signed PDF" (reviewers
  and admins, only when signed as the visit is now) opens the phone's share sheet
  with the PDF attached; where files can't be shared, the PDF downloads and a new
  email opens. No email service: the person's own app sends it, so OneField never
  sees the address. OneField notes who sent which signed copy, how and when (add-only;
  a closed share sheet notes nothing; choosing Mail then cancelling still counts).
  A character the PDF font can't print stops the PDF rather than print a blank. Why:
  owner, 2026-12-12/13.
- **2026-12-13: The typed signature name isn't tied to the profile name.** The report
  prints the profile's full name; the cursive image is whatever the signer typed. Left
  as is: signers are assumed to use their own name; revisit after field testing (owner).
- **2026-12-12: Field screens: jump around, not one by one.** From a first-timer
  walkthrough: quick actions always at the bottom of the visit screen (Note, Photo,
  Sample, Check out); a stopped work area has its own Fix and check again button;
  every part of a work area's setup is listed and tappable (scope and inspection wait
  for the briefing, whose answers they depend on); the briefing and inspection have
  numbered parts to jump to and Finish later (saving still checks every part). One
  tap starts a listed work area. The manometer keeps no default sign (raw entries as
  typed): the button now says − / + with why. Plain words for today's work, counts
  that can wait and HEIC. Why: owner, 2026-12-12 ("access other parts so it's not one
  by one").
- **2026-12-12: The PCM data sheet is page 2 of the daily log's Word file.** The
  firm's template has it there (not Excel), landscape, with its columns. Every number
  from the app's tested calculations (minutes and litres from the pump taps, f/cc with
  the blank subtracted; "<0.01", blanks "NFO"), never the sheet's own totals. Both
  flows print ("10.0 / 10.0") so a pump that dropped shows; flow drift and results
  that can't be worked out yet are written under COMMENTS; a sample not counted yet
  says "Not counted yet". Replaces "the firm's Excel layout" in CLAUDE.md. Why: owner,
  2026-12-12; the firm's own template.
- **2026-12-12: The Daily Log (step 1).** Each checked-out visit with visit details
  has a Daily Log to download as Word, in the firm's layout (Test job F): Date,
  Client, Project, Work Location, Industrial Hygienist; Time | Notes ("1500"). Rows
  come only from recorded data, word for word for notes; no AI yet. Lunch, hours,
  mileage and expenses stay in the app (the rep logs them after each day) and don't
  print. Marked "Draft: not yet reviewed" with a blank "Reviewed by" until reviewer
  sign-off. Field blanks aren't rows (no pump times; they're on the data sheet).
  Later: Excel data sheet, PDF, AI rewording (wording only), signature. Why: owner,
  2026-12-12; the firm's real log has no hours or mileage.
- **2026-12-12: Photos on a visit.** The tech adds photos on their open visit: where
  on site (typed), work area (picked, or "Not in a work area"). Kept **full size**:
  location and every other hidden detail (camera, thumbnails, text) are cut out of
  the file on the phone without re-drawing it, and the server re-checks the stored
  file before the record saves. A real HEIC file is refused in plain words (iPhones
  send JPEG for uploads; converting would mean re-drawing). The time taken comes from
  the photo, and the tech can change it with a reason (saved as entered later; the
  photo's own time is kept beside it); a photo with no time needs one typed. The tech
  who took a photo can **delete it, or delete and take a replacement**, while the
  visit is open: the picture is deleted for good, the record stays ("removed by …,
  at …") for the reviewer. This is the one exception to "never drop saved field
  data". Photos aren't in the monitoring or clearance reports (the pilot firm's past
  reports have none); mold and inspection reports use them later. A photo may be
  taken before check-in (up to a day before; no flag: the tech arriving early).
  **Only the server writes photos:** the phone uploads to a private holding
  folder, the server checks the file and writes the real photo and its record
  with the Supabase secret key (server-only, `lib/db/photo-secret.ts`), so the
  location check can't be skipped; the holding folder is cleared at check-out.
  Why: owner, 2026-12-12; the secret key after /security-review found a tech
  could skip the server's check with their own login.
- **2026-12-12: Sampling shortfalls on the dashboard.** "Needs attention" lists each
  visit checked out in the last 7 days that's short of its sampling minimums (first
  shortfall, "+n more"), linking to the visit; open visits aren't listed (the IH may
  still take samples). Same wording as check-out and the visit page; workers by
  initials only. Warn only. Drops off after 7 days until reviewer sign-off can clear
  it. Why: the office sees shortfalls without opening every visit (owner's yes).
- **2026-12-12: Final clearance needs at least 2 samples, whatever the containment
  size.** No size cut-offs: the IH decides how many more to take. Replaces the
  2026-11-28 size bands (under 1,500 SF 2, under 5,000 SF 3, 5,000 SF and up 4).
  Why: the pilot firm's IH, 2026-12-12 ("minimum is 2 no matter what size").
- **2026-11-29: Sampling minimums (air samples step 3).** The tech taps each work
  area's work today (Prep work / Abatement / Final clearance, one or more; "Same as
  last visit" the next day); the phone's date can't tell these apart. Minimums count
  per work area. The firm's minimums are versions an admin adds; each visit is
  checked against the version in place when it started, so past days never change.
  The IH can change a minimum on site for "today only" or "rest of this job", with a
  reason; the reviewer sees every change. Shortfalls are warned at check-out and
  shown on the daily report preview; nothing is blocked. The excursion-per-worker
  check waits for step 4 (worker identity). "Rest of this job" also reaches another
  tech's visit on the job that is still open when the change is made; a visit
  already checked out keeps what it had. The pilot firm and the Test firm start with
  the pilot defaults; a new firm starts with none (flagged until its admin saves
  them), never another firm's numbers. Why: owner's answers, 2026-11-29; /code-review.
- **2026-11-29: Fiber counts (air samples step 2).** The tech who took a PCM sample
  enters its count (fibers in halves, fields 100 unless changed), also after
  check-out; so can the firm's reviewer or admin. A recount is a new entry with a
  reason: the first is kept, the newest is used, the reviewer sees all. With no field
  blank counted (or none taken) a sample shows no f/cc, only a flag; the blank is never
  assumed 0. TEM results come from the lab (not entered yet). f/cc is never stored;
  it's worked out from the count, the litres and the visit's blanks. Final clearance
  per work area passes only with enough samples for the containment size (pilot
  defaults until step 3 makes them a firm setting) and every PCM result below 0.01
  f/cc; TEM clearance waits for the lab. Personal and excursion samples aren't
  flagged against 0.01 (it's a re-occupancy level, not a worker limit).
  Why: owner's answers, 2026-11-29; CLAUDE.md "no fallbacks"; /code-review.
- **2026-11-29: Air samples, owner's answers.** Fields counted default to 100 and the
  tech can change them. Containment size (SF) is typed once per work area when its
  first clearance sample starts. f/cc follows the CLAUDE.md formula (blank subtracted);
  the owner will send more worked examples. Personal samples get the full protected
  worker identity (encrypted name and SSN last-4, reviewer/admin only), built as its
  own careful step, not a "Worker 1" shortcut. Order: 1 samples and pumps, 2 analysis,
  3 minimums, 4 personal samples. Why: owner, "build all of it slowly and with safeties".
- **2026-11-28: Asbestos type can be "N/A" (not applicable).** An N/A button sits beside
  "Asbestos type and %" on the office, document-review and on-site forms. N/A is an
  answer; blank still means "not stated yet". Text is always saved exactly as typed; N/A only fills an empty
  box. A bare "NA" is not taken as N/A (on lab reports it usually means "not
  analyzed").
  Why: owner; some materials have no asbestos type to give. Category keeps its
  options as they are (Not stated, Friable, Category I, Category II), with no N/A.
- **2026-11-28: Test data comes only from the pilot firm's jobs; Test job A is retired.**
  Tests use look-alikes of Test jobs B to G (invented names, firms and addresses; real
  times, flows, counts and materials). The real files stay in the owner's Documents
  folder and are never copied or committed. Test firm is kept for trying things out.
  Why: the owner wants every test to reflect the pilot firm's own jobs and paperwork.
- **2026-11-28: Two material-list readers, picked by layout.** The pilot firm's surveys
  (summary table + sample inventory, no quantities) are read by a survey reader;
  reports written one paragraph per material keep the paragraph reader, tested on a
  fully invented report. Trace (<1%) samples are listed and flagged (lab recommends
  TEM), never counted as asbestos-containing; summary vs inventory disagreements are
  shown, never resolved by the app. Why: the paragraph reader found only junk rows on
  the pilot firm's survey; the owner wants other firms' reports still readable later.
- **2026-11-28: Virginia DOLI doesn't apply to residential jobs** (pilot firm's IH). A
  job marked "Not needed: Residential" shows no DOLI warning; any other reason keeps
  the DOLI check for Virginia friable material, with its date box still in use.
  "Residential" only comes from its own button (typing it under Other is refused).
  Why: the pilot firm's IH says Virginia DOLI doesn't apply to residential jobs, so
  a warning there would be noise the reviewer learns to ignore. Replaces "DOLI warning stays until the IH confirms" below.
- **2026-11-28: Apartment buildings with more than 4 units: each unit is its own
  containment with its own final clearance** (pilot firm's IH). For the air samples
  and clearance feature: work areas, clearance sample minimums and clearance
  letters are per unit, never shared across units. Why: the pilot firm's IH; each
  unit is re-occupied on its own, so each needs its own clearance result.
- **2026-11-28: Notifications and permits can be "not needed" for a job.** The office
  picks Needed (default) or Not needed with a reason: Residential, or another reason
  typed in. Not needed hides the NESHAP warning (the Virginia DOLI warning for friable
  material stays until the pilot firm's IH confirms; **Replaced** by "Virginia DOLI
  doesn't apply to residential jobs" above); the reviewer sees the reason,
  who marked it and when (stamped by the database), and the daily report will print "Notifications: not required
  (reason)" once the report is built. Dates already saved are kept. Why: owner;
  residential jobs don't need them. The pilot firm's IH to confirm how larger
  apartment buildings and Virginia DOLI are handled. Replaces "a missing one is
  flagged" for those jobs (CLAUDE.md updated).
- **2026-11-28: Two strengths of delete confirmation.** Deleting one row (a material)
  asks "Delete X? This can't be undone." (Yes, delete / Cancel). Deleting a whole job
  needs the word "delete" typed. Why: a job takes its material list and documents
  with it, so it gets the stronger check. (Raised by /code-review.)
- **2026-11-28: Sign-in links open where they were requested.** A link from the
  login page opens on that copy of the app (live, or the owner's Mac); invitations
  always open on the live app; Vercel previews get live links. Redirect URLs never
  use a wildcard in the host. Why: testing on the Mac needed links that come back
  to it; /security-review showed a preview wildcard would let other people's sites
  receive real sign-in tokens. Details: `docs/launch/sign-in-rules.md`.
- **2026-11-26: Password sign-in stays enabled in Supabase** (the app offers email
  links only). Replaces the open question above. The security review checks it.
- **2026-11-26: Launch safety docs** live in `docs/launch/` (data rules, sign-in rules,
  threat map, launch checklist, edge-case tests). Every new field screen is checked
  against the edge-case list. Why: catch double taps, odd input and missing backups
  before real users do.
- **2026-11-26: Every database change goes through a migration file**, never by hand in
  the Supabase dashboard. Why: every change can be reviewed, repeated and tested.
