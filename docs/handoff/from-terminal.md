# From Claude Code → the planning chat

Claude Code adds an entry here at the end of every session (newest on top), and ends
every reply with a short "For the chat" block the owner pastes into the planning chat.
Same no-real-names rule as the rest of the repo.

Entry format:
## YYYY-MM-DD: <feature>
- Built: what changed, in plain words
- Commits / migrations: ids
- Review routine: which checks ran, what they found, anything that couldn't run
- Live?: merged to main and deployed, or still on a branch
- Left / next: what's unfinished
- Questions for the owner or the pilot firm

---

## 2027-01-01: Offline step B2 (morning setup with no signal)
- Built: checked in with signal, a tech can lose it and still do the briefing, scope, scope
  change, inspection and "Fix and check again"; each waits on the phone in amber ("not sent
  yet") and is sent in order with its tap time. "Authorize work" works with no signal on a
  passing reading or no containment (owner's yes), checked again by the server. If the
  server turns an entry down, what builds on it is held, the phone says "Work isn't
  authorized" in red, and the check-out waits until it's sorted out.
- Commits / migrations: 0b63ab4, 9718e49, 3a9dfd4; no migration.
- Review routine: unit 604 pass; typecheck + lint + build clean; npm run e2e 32/32 incl. 3
  new setup-no-signal tests; screenshots in OneField-reports/screenshots/offline-b2;
  edge-case list updated. /code-review 10 findings, all fixed (the worst: a day's list of
  waiting entries could have frozen the phone). /security-review no findings. Slow 4G: a
  tap shows its working state in 1 ms, a setup step opens in 153 ms. Not run: a real iPhone
  in airplane mode (needs the owner's phone).
- Live?: merged to main (the owner asked to push it through, 2027-01-01).
- Left / next: owner's airplane-mode test on an iPhone; step C (photos later). Not covered:
  setup when the check-in itself had no signal.
- Questions: none new.

---

## 2027-01-01: Isolation suite and security headers
- Built: (1) security headers on every page and the reviewer's AI change request escaped;
  a script that gives the test people new passwords. (2) Repeatable isolation tests, no
  app change: another firm's admin, reviewer and tech, and someone with no firm, try every
  table, function and file folder (a new one fails the test until it's covered); and a
  second made-up firm ("Test firm two", kept on the live project, @example.test people)
  opens every kind of Test firm page and download by its address, and sends the office's
  and tech's own recorded button requests again.
- Commits / migrations: 55152ce, 8abf67e, 10f1db1, 7481b4a, 209e9e1; no migration.
- Review routine: unit 585 pass; typecheck + lint + build clean; npm run e2e 29/29; both
  database tests pass (43 tables). /code-review 10 findings, all in the new tests, all
  fixed. /security-review no findings. Not run: slow-4G (no field screen changed).
- Live?: merged to main (owner's yes, 2027-01-01).
- Left / next: offline B2 (morning setup with no signal). Owner's yes: "Authorize work"
  may be tapped with no signal, only on a passing reading or with no containment, marked
  "not sent yet" and checked again by the server. Owner: leaked-password protection in
  Supabase, airplane-mode test on an iPhone.
- Questions: none new.

---

## 2027-01-01: Offline step B (today's visit opens with no signal)
- Built: a service worker (public/sw.js, no new package) keeps the app's own files and a
  copy of the visit you're checked in to and its Start a sample screen. With no signal
  (or a server that doesn't answer in 4 s, or answers with an error) they open from the
  copy with "No signal: showing what was loaded at …"; the step A taps work there; when
  the server answers again the waiting taps are sent and the screen refreshes in place.
  A screen never opened with signal shows a plain "No signal" page. App manifest added
  (opens from the home screen like an app). CLAUDE.md's "never cache firm data" rule
  has this one exception (owner's yes, 2026-12-31).
- Commits / migrations: 5107810, f8d5681 (+ this handoff); no migration.
- Review routine: unit 585 pass; typecheck + lint clean; npm run e2e 26/26 incl. the new
  offline-screens test (kept at check-in, server error shows the copy, no signal: visit
  and Start a sample open, note and pump wait, never-opened screen, signal back sends
  and refreshes, copy gone at check-out); screenshots in OneField-reports/screenshots/
  offline-b; edge-case list updated. /code-review 10 findings, all fixed.
  /security-review no findings. Not run: slow-4G speed check; a real iPhone in airplane
  mode (needs the owner's phone).
- Live?: on branch offline-b, waiting for the owner's merge yes.
- Left / next: B2 (morning setup with no signal), C (photos later), then the App Store /
  Google Play apps.
- Questions: none new.

---

## 2027-01-01: Offline step A (live taps wait on the phone with no signal)
- Built: with no signal, check in, log notes, Start pump, Stop pump, check out (and a
  clearance containment size) go into "Waiting to send" on the phone, in amber, never
  "Saved"; sent by themselves in the order tapped, with the tap times, when signal comes
  back (the phone's online signal, opening the app, or Send now; no timer). A pump
  started with no signal gets its sample ID when sent and can be stopped meanwhile. A
  turned-down entry shows why and what was typed (Try again / Remove). Sign-out blocked
  while your entries wait; they're listed on the home screen too. A new worker's sample
  still needs signal. Also fixed: field screens' room for the bottom bar (Check out now
  could sit under the bar when morning setup wasn't started).
- Commits / migrations: d77fade, 99323cc (+ this handoff); no migration.
- Review routine: unit 585 pass; typecheck + lint clean; npm run e2e 25/25 incl. 3 new
  no-signal tests (no signal; saves cut off with reload, sign-out blocked; whole visit
  offline to visit details); screenshots in OneField-reports/screenshots/offline-a;
  edge-case list updated. /code-review 9 findings, all fixed. /security-review no
  findings (note below the bar: another person's unsent entries stay on a shared phone
  until they sign in again). Not run: slow-4G speed check (no new server call).
- Live?: on branch offline-a, waiting for the owner's merge yes.
- Left / next: step B (screens open with no signal), step C (photos later), then the
  App Store / Google Play apps. Try it on a real phone in airplane mode.
- Questions: ask the IH whether labeling the cassette once the sample ID arrives works.

---

## 2026-12-31: Spoken notes (Speak button on the log box) and the marketing website
- Built: a Speak button on the visit's "Add to the log" box. It uses the phone's own
  speech-to-text, one phrase per tap; the words go into the box for the tech to read and
  fix; no save while the microphone is on. A note that still holds spoken words saves
  marked spoken; the reviewer's visit page shows "Spoken (checked by the tech before
  saving)", the tech's log shows "Spoken"; the daily log prints it like a typed note.
  Also the marketing website (`website/`, static): who we serve, features, two videos
  (test data only), a working f/cc calculator, FAQ, Log in to the app, Google-ready
  (title, description, structured data, robots.txt, sitemap with videos).
- Commits / migrations: voice-notes f03e9e6, 3f69875 + spoken-note browser test; website
  ac7cac2, de90fd1, 5e97b37. Migration 20261231000040_spoken_notes applied live
  2026-12-31 (owner: "apply all migrations and all merges and put the website live").
- Review routine: unit 573 pass; typecheck, lint clean; SQL trial spoken_notes 4/4;
  `npm run e2e` 21/21 on the live database after the migration, plus the new
  spoken-note test (pretend microphone) passed; screenshots in
  OneField-reports/screenshots/voice-notes. /code-review 8 findings, all fixed;
  /security-review no findings. Security Advisor: no new findings (only the known ones).
  Not run: speed on slow 4G for the Speak button (it adds no server call); a real
  iPhone/Android microphone test (needs the owner's phone).
- Live?: merged to main and deployed (app). Website: its own Vercel project
  "onefield-website" (root `website`), live at onefields.app and www.onefields.app
  (domains moved 2026-12-31; checked: page, robots.txt, sitemap, videos, Log in link;
  app.onefields.app unchanged). Google Search Console: Domain property onefields.app
  verified (owner's Gmail; TXT record in Cloudflare, no Google access to Cloudflare),
  sitemap submitted (1 page, 2 videos found), home page re-indexing requested.
- Left / next: owner tries Speak on a real phone; Google Search Console (owner's Google
  account); demo email address and the "Maryland and Virginia" line to confirm. Next
  build: offline, step A (saves kept on the phone, sent later with the real tap time).
- Questions: none new.

---

## 2026-12-27: Every page and every button, before every merge
- Built: `tests/e2e/every-button.spec.mjs` opens every page the admin and reviewer (computer)
  and the admin and tech (phone) can reach in the Test firm and presses every button on the
  firm's pages and a job made for the run; fails on an error page, a missing page, a broken
  link or download, a browser error, or a server or database error. Last run: 66 pages,
  20 downloads, 40 presses, no problems. Sign out and Restore job got their own tests. The
  whole suite (`npm run e2e`, 21 tests) is now step 2 of the review routine (CLAUDE.md,
  /ship-feature).
- Not pressed anywhere yet: Send invitation, Send signed PDF (mail), Ask OneField to
  change (AI), cancel an invitation, save minimums / report wording / a member's role
  (each makes a new settings version). Signing, deleting, removing, check-in/out and AI
  drafting are pressed by their own tests that undo themselves.
- Commits / migrations: every-button 6f252ab + review fixes; no migration.
- Review routine: 21 browser tests, 562 unit tests pass; /code-review 9 found (cancel
  invitations, mark-complete starving later runs, settings re-saved, a too-broad 404 check,
  buttons silently missed; 4 nits), all fixed. No invitations existed, so none were lost.
  Test jobs all cancelled or deleted; members unchanged.
- Live?: merged to main (tests and rules only; the live app is unchanged).
- Left / next: owner to answer the TEM questions with the IH (reminder for 2026-12-28);
  license numbers on reports (owner to decide).

---

## 2026-12-27: Team page after removing someone; past members by name
- Built: the Team page (and office job pages) failed after removing a member (live, first
  hit by the owner): the database hid the removed person's profile. Now a firm's admins
  see past members by name and email, marked Removed, with Add back; others see "A former
  team member". Members join only by invitation or the owner console (the direct "admins
  add members" rule is gone). Signed copies keep the signer's name and titles as signed.
- Commits / migrations: be5d2c9, 2e28cc2, merge cf624f8; migration 20261228000039 applied live.
- Review routine: 562 unit tests; browser test (remove Test Tech Two -> shown by name,
  Removed, job page loads -> Add back) passes live; /code-review (low) no findings;
  security check 1 finding (admin could add a stranger as a removed member to read their
  profile), fixed in the same migration; rolled-back trial 8 of 8; Supabase advisors: no
  new findings.
- Live?: yes.
- Left / next: license numbers on reports (owner to decide); TEM results entry after the IH.

---

## 2026-12-27: Browser tests (dry run rehearsal) and the desktop office layout
- Built: `npm run e2e` (Playwright, local build on the live database, test people only):
  the dry run's whole day (office setup; the tech's day at iPhone size with two tabs, a
  double tap, lost signal, an entered-later note, a failing manometer and re-check, a 6%
  flow drift; counts; signing the daily log and the final report from the Dashboard;
  Word/PDF downloads), sign-in cases, and the desktop layout. Each run's job is
  cancelled afterwards. Desktop layout (computer, office only): sidebar with jobs
  grouped Today/Yesterday/This week/This month/Older/Closed, the open job broken into
  its visits, final report and materials with dots for what's to sign (the Dashboard's
  own final report check), Settings, account; top bar with where you are (from the
  Dashboard: starts there), search (Cmd/Ctrl+K), hide sidebar. Phones and techs unchanged.
- Commits / migrations: e2e-suite 60ba283, cef104f; desktop-layout 5192526 + review
  fixes; no migration.
- Review routine: 562 unit tests; 14 browser tests pass; /code-review on e2e-suite 10
  found, all fixed; on desktop-layout 10 found (stale dots after signing, server/browser
  time zone grouping, a sidebar failure breaking pages, a second "to sign" rule; 6 nits),
  all fixed; security check on desktop-layout: no findings. The dry run rehearsal found
  nothing broken in the app.
- Live?: branches e2e-suite and desktop-layout (on top of it), waiting on the owner's
  "merge".
- Left / next: TEM results entry after the IH's answers.

---

## 2026-12-27: Dashboard lists final reports to sign; nothing of cancelled jobs
- Built: Needs attention shows "Sign the final report: (address)" (never signed) or "Sign
  the final report again" (changed since signed), opening the report's Sign panel with
  "← Dashboard"; when something stops signing it says what ("can't be signed (again)
  yet: ...") and opens the report's top. A complete job's report, signed and untouched
  since, isn't rebuilt on every load. Cancelled jobs get no Needs attention items, except
  "still checked in" (wrong hours whatever the status). Their hours still count.
- Commits / migrations: 937100d + review fixes; no migration.
- Review routine: 547 unit tests (new lib/checks/final-sign.ts tests); browser test as
  the test reviewer on the 1 Training Way test job (edit text -> "sign again" -> lands
  on #sign; text put back -> item gone); /code-review 7 found (3 important: speed,
  swallowed not-found/redirect, hidden open visit; 4 nits), all fixed. /security-review
  not required (no migration, RLS, route, sign-in, upload or AI change; reads use the
  signed-in person's own client).
- Live?: branch dashboard-final-report, waiting on the owner's "merge".
- Left / next: TEM results entry waits on the IH's answers (units, pass level, per
  sample or average, lab PDF, who enters it).

---

## 2026-12-27: Cancelled job status
- Built: an admin cancels a job that has visits (it can't be deleted), with a reason; who
  and when set by the database; records stay; no new visits; off the techs' home screens
  and the Dashboard's setup checks; "Restore job" goes back to Active. Not for complete
  jobs or while someone is checked in. Worker identities on cancelled jobs follow the
  firm's deletion schedule (from the cancellation date).
- Commits / migrations: 961f124, 24074c3; migrations 20261226000037 and 20261227000038
  applied live.
- Review routine: 532 unit tests; rolled-back SQL trials (37; 38 with 11 checks); browser
  test on the 200 Dry Run Road test job (cancel, tech can't check in, restore);
  /code-review 3 found, fixed; security check 4 found (admin-only and reason fixed in the
  database; complete/open-visit blocked; worker-data schedule extended). The visit-open
  point was already true for complete jobs and is now blocked for cancelling.
- Live?: merged to main (owner's words, 2026-12-27).
- Left / next: TEM entry, "final report ready to sign" on the Dashboard.
- Questions: none.

---

## 2026-12-26: "Open the final report" centered
- Built: the job page's "Open the final report" button text is centered like every other
  link button (it lacked the link-button centering; the only one in the app).
- Commits / migrations: 20a5795; no migration.
- Review routine: 532 unit tests; checked at phone and desktop size (text centered,
  screenshots in OneField-reports/screenshots/center-report-button). /code-review and
  /security-review not run (one class name on one link).
- Live?: merged to main (owner's words, 2026-12-27).
- Left / next: Cancelled job status (migration 37 applied; browser test and reviews).
- Questions: none.

---

## 2026-12-26: The app says OneField
- Built: every on-screen "Claude" now says OneField; "(AI)" where it shows what AI wrote
  (draft buttons, "OneField's version (AI, not saved yet)", version history, job page).
  Printed reports never said Claude.
- Commits / migrations: c74dacd; no migration.
- Review routine: 532 unit tests; /code-review: no findings. Not run: /security-review
  and screenshots (wording only).
- Live?: merged to main (owner's words, 2026-12-26).
- Left / next: TEM entry, "final report ready to sign" on the Dashboard.
- Questions: none.

---

## 2026-12-26: Back to the Dashboard from Needs attention; "Ask OneField"
- Built: a page opened from a Needs attention item shows "← Dashboard" (visit page, job
  page, failed-saves report), so items can be cleared one after another. The final
  report says "Ask OneField to change it" / "Ask OneField".
- Commits / migrations: 4ec83a2, 4307556; no migration.
- Review routine: 532 unit tests; browser check (4 item kinds return to the Dashboard);
  /code-review: no findings. /security-review not run (links and wording only).
- Live?: merged to main (owner's words, 2026-12-26).
- Left / next: owner to decide on the other "Claude" mentions on the final report.
- Questions: rename the other "Claude" mentions to OneField, or keep "AI" where it shows
  what AI wrote?

---

## 2026-12-26: Needs attention opens the exact spot
- Built: "Sign the daily log" only when the log can be signed; otherwise the item says
  why ("… can't be made yet: no work area was recorded …"). Every item opens its spot,
  outlined: #sign, #daily-log, #details, #minimums (visit page), #setup (job page).
  Found by the owner: the 100 Example Way item led to a visit with no work recorded.
- Commits / migrations: 7f8a3e3, dd192d6, 589e4c8; no migration.
- Review routine: 531 unit tests; browser check (item opens the outlined daily log part;
  screenshots in OneField-reports/screenshots/attention-links); /code-review 1 nit, fixed.
  /security-review not run (links and wording; no access change).
- Live?: merged to main (owner's words, 2026-12-26).
- Left / next: TEM entry, "final report ready to sign" on the Dashboard.
- Questions: none.

---

## 2026-12-25: Your name and the Quick job color fix (planning-chat items)
- Built: a "Your name" screen (/your-name, from home): each person enters their own full
  name; asked before the first check-in and in both sign panels. No one's name was set by
  script or SQL. Quick job: describing words (colors, tile sizes) stay with their own
  material ("Brown baseboard mastic"), never in the previous location.
- Commits / migrations: 23266ff, 2e88cb9 (name); 24985e5, 2efbcf8 (Quick job); no migration.
- Review routine: 525 / 523 unit tests; browser check of the name screen at iPhone size
  (refusals, safe return path, no name saved); /code-review: 1 fixed (name), 2 nits fixed
  (Quick job); security check of the name screen: no findings.
- Live?: merged to main (owner's words, 2026-12-26). 400 Mirror Lane left alone.
- Left / next: the owner enters their name in the live app and checks Quick job.
- Questions: none.

---

## 2026-12-25: Passwords
- Built: after a sign-in link, someone who hasn't set a password is offered "Create a
  password" (10+ characters, typed twice; "Not now" allowed, asked again next link);
  email + password on the login page (one plain message when wrong); a "Password" link
  on home to change it. Supabase stores and checks passwords. The app notes when a
  person sets one on its screen (Supabase keeps random passwords on some accounts, so
  its record can't tell).
- Commits / migrations: 6b15ad1 … 35003b9; migrations 20261225000035 and 36 applied live.
- Review routine: 519 unit tests; rolled-back SQL trials passed; browser test at iPhone
  size (offer, too short, mismatch, save, password sign-in, wrong password, link with a
  password, change screen; screenshots in OneField-reports/screenshots/passwords);
  /code-review 3 found (1 not a problem: every account has a profile row; 2 fixed);
  security check and /security-review: no findings.
- Live?: merged to main (owner's approval, 2026-12-25).
- Left / next: owner sets Supabase minimum password length 10; leaked password check
  with the Pro upgrade. Also: TEM entry, "final report ready to sign" on the Dashboard,
  the IH dry run, the IH's answers on Job F (manometer reading, crew size, decon,
  personal samples).
- Questions: none.

---

## 2026-12-25: Desktop office view
- Built: office pages (Dashboard, Jobs) use more of the screen at 1024 px and up; the
  Dashboard in two columns (Needs attention and hours left, On site now right; on a
  phone On site now stays on top); "Sign the daily log" items first in Needs attention
  (checked out in the last 30 days, details in, no sign-off); after sign-in an admin or
  reviewer of one firm on a wide screen lands on its Dashboard (once per session).
  Field screens unchanged.
- Commits / migrations: 6b0b6b9 and the review fix; no migration.
- Review routine: 514 unit tests; screenshots at desktop and phone size
  (OneField-reports/screenshots/desktop-office); landing checked (reviewer on a computer
  → Dashboard; reviewer on a phone and tech on a computer → home); /code-review 1 nit,
  fixed. /security-review not run (layout and a read of sign-offs; no access change).
- Live?: merged to main (owner's approval, 2026-12-25).
- Left / next: passwords; full jobs table and "final report ready to sign" later.
- Questions: none.

---

## 2026-12-25: Job F real-time replay and the zero-count fix
- Built: fix for a clean 0-fiber count being flagged "fewer than the field blank" (it
  would also have stopped a clearance letter); fibers per field compared directly.
- Found by the replay of Test job F on the real clock (3:00 to 7:26 PM): background 36
  min / 360 L, area samples 120 / 1,200 and 119 / 1,190, 8.5 fibers on 1,200 L = 0.0035
  f/cc, blanks NFO: all match F. F has no manometer reading or crew size (the app needs
  both); the clearance samples weren't started (a gap in the replay script, not the app).
- Commits / migrations: 22ae7cd, 4af48fc; no migration.
- Review routine: 513 unit tests (4 new, 3 fail on the old code); /code-review 1 nit,
  fixed. /security-review not run (one calculation; no access change).
- Live?: merged to main (owner's words, 2026-12-25).
- Left / next: sign the replay's daily log on the fixed build; desktop office view,
  passwords. Questions for the IH: F's manometer reading, crew size, decon choices,
  personal samples.

---

## 2026-12-25: Field fixes from the Job F replay
- Built: a drywall/plaster removal method; sample IDs unique across the firm per day.
- Commits / migrations: 052beca; migration 20261225000034 applied live.
- Review routine: 509 unit tests; rolled-back SQL trial passed; phone screenshot of the
  method list; /code-review 1 finding, not a problem (the table already limits IDs to
  MMDDYY-NN). /security-review not run (a list value and numbering; no access change).
- Live?: merged to main (owner's words, 2026-12-25).
- Left / next: zero-count fix, desktop office view, passwords.
- Questions: none.

---

## 2026-12-25: Owner console
- Built: the app owner's console (/owner): customer firms as counts and setup done / not
  done, create a firm and invite its first admin (or resend the link), invite a new
  admin, change a firm's status with a reason, the add-only owner log. Firm status
  (pilot, active, suspended, leaving, test), stored and shown. Invitations expire after
  7 days (shown on the Team page). A firm can't lose its last admin. Admins may change
  only their firm's name and a member's role/active flag.
- Commits / migrations: 83c2c89 … 9c4f7f6; migrations 20261225000032 and 33 applied live
  (Security Advisor: only the expected notes).
- Review routine: 509 unit tests; rolled-back SQL trials (8 of 8, 5 of 5); browser check of
  non-owners (no link, /owner not found) and the Team page expiry; /code-review 3 found,
  fixed; security check 2 found, fixed; /security-review none. Not run: the owner-side
  screens in a browser (only the owner's own account is an owner; the owner will check
  /owner on the live app). No new field screens.
- Live?: merged to main (owner's standing approval, 2026-12-25).
- Left / next: the owner checks /owner live; desktop office view, field fixes, passwords.
- Questions: none.

---

## 2026-12-25: Logo in the app
- Built: the owner's logo files ("Twist in the lens") in public/brand/; browser tab and
  iPhone home-screen icons (app/icon.svg, app/favicon.ico, app/apple-icon.png); the
  wordmark replaces the plain "OneField" text on the home and sign-in screens; the
  loading spinner beside the longer waits (Claude drafting or rewording, reading a
  document or photo, uploading a photo, getting a signed PDF, showing worker names),
  the on-orange version on orange buttons. Colors unchanged (globals.css). The
  favicon was re-saved as RGBA (the build refused the RGB one), same pixels.
- Commits / migrations: 5dd1d15, 378bbc0, 647786f; no migrations.
- Review routine: types, lint and 509 unit tests pass; screenshots at iPhone and desktop
  size in OneField-reports/screenshots/brand-logo; /code-review (low): no findings.
  /security-review not run: images and display only (no route, sign-in or data change);
  the SVGs were checked for scripts and outside links (none). No new field screens, so
  the edge-case list and slow-4G check don't apply.
- Live?: merged to main when the owner says so.
- Left / next: the desktop office view and the owner console (plan and mockups done,
  waiting on the owner's yes); the Job F replay is running.
- Questions: none.

---

## 2026-12-25: End-to-end dry run, two fixes
- Built: a full pretend day on a fresh test job (office setup, tech day at iPhone size
  with a failing then passing manometer, 4 samples with one drifting pump, photo, note,
  check-out, visit details, counts, signed daily log, Claude final report, signed Word
  and PDF, Send). Two bugs found and fixed: re-check saves failed (wrong column name in
  the retry check); the signed PDF refused on any day with a flow drift over 5% (the
  drift text used an arrow the PDF font can't print; now "10.0 to 10.8 LPM").
- Commits / migrations: 75c0af6 (merged fa4bda4), 5b286dd; no migrations.
- Review routine: 509 unit tests pass (1 skipped); a column guard test fails on the old
  code; a drifting-sample PDF test; browser re-run of both fixes; /code-review (low) on
  each: none, and 1 question answered (the on-screen working line never prints).
  /security-review not run: wording and one column name, no access change.
- Live?: both merged to main and deployed.
- Left / next: the same dry run with the IH; the owner's steps (owner-steps.md); the
  first field day. The test job "200 Dry Run Road" stays as test data.
- Questions: none.

---

## 2026-12-25: Safety work before the first field day
- Built: a removed tech loses access to everything, also their own past records, and
  can't add to or check out a visit left open; final reports are saved by the server
  only; a retried save never silently drops an edit; the clearance minimum is one
  number at any size when the firm sets one number; clearance judged per work area in
  the final report; notifications (NESHAP, DOLI) and permits print on the final report
  and a missing permit is flagged; pump-calibration flags on the signed data sheet; the
  failed-save log per firm, kept on the phone until logged; Sentry crash alerts (no
  personal data, off until the owner adds the key); launch docs (dry-run.md,
  owner-steps.md, 4 edge cases, "still shaky").
- Commits / migrations: 41f366e … fd2ffc6; migrations 20261214000030 (removed member)
  and 20261225000031 (server-only report saves, check-out needs membership) applied live
  (Security Advisor: nothing new; save_final_report no longer callable by signed-in people).
- Review routine: 493 unit tests pass/1 skip; rolled-back SQL trials for both migrations;
  live check: a removed test tech sees 0 everywhere; browser check: the letter saved
  through the server-only path. Whole-codebase /code-review (10) and /security-review
  (2) findings fixed; branch /code-review 10 findings fixed; branch /security-review
  none. New package: @sentry/nextjs 11.27.0.
- Live?: merged to main and pushed.
- Left / next: owner: set clearance minimums to 2/2/2; owner-steps.md (Supabase Pro +
  restore test, Vercel rollback drill, Sentry key); the dry run with the IH; re-sign
  the test daily logs once. Then the first field day (PCM only, paper in parallel),
  then TEM results.
- Questions: none.

---

## 2026-12-14: Send for the final report (step 3a)
- Built: "Send signed PDF" on the final report (reviewers and admins, when signed as it is
  now): the phone's share sheet, or on a computer a download and a new email with the
  subject filled in; a Sent list (who, when, how; never to whom). The Send button and the
  Sent list are now one shared piece for daily logs and final reports.
- Commits / migrations: d88ed06, e644050; migration 20261214000029_final_report_shares
  applied live (Security Advisor: nothing new).
- Review routine: 483 unit tests pass/1 skip; rolled-back SQL test passed; browser test
  (live database, test accounts): visits left out, re-signed, Send downloaded the PDF and
  opened an email, Sent list right, a tech sees no Send; /code-review 5 findings, all
  fixed; /security-review no findings.
- Live?: merged to main and pushed.
- Left / next: the owner chose "safety first" before TEM: whole-codebase /code-review and
  /security-review, a removed-tech access test, basic error alerts; owner: Supabase Pro +
  restore test, Vercel rollback drill, real iPhone checks, firm wording and accounts.
  Then the first field day (PCM only, paper in parallel), then TEM results.
- Questions: none.

---

## 2026-12-14: Agentic setup and coding discipline (step 2 of the Dec 13 order)
- Built: a Stop hook (.claude/hooks/require-green.sh) that won't let Claude end a reply
  while the type check or unit tests fail after code changes (3 tries, then TESTS
  FAILING; sees new untracked files; stops a hung run after 9 minutes; lets go without
  jq); read-only spec-checker and security-checker agents with the Supabase skills
  (CLAUDE.md's migration rule wins); /ship-feature (review routine, stops before the
  merge); CLAUDE.md "Coding discipline" with proof before done; npm run typecheck.
- Commits / migrations: a180129, e2117bb, 9b263e8; no migration.
- Review routine: hook tested on the Mac (green passes, unchanged skipped, failing test
  blocks 3 times then lets go, new folder with a type error blocked, bad input lets go);
  /code-review 7 findings, all fixed; /security-review no findings (one hardening done).
  Claude Code 2.1.333; /goal not confirmable from the CLI (owner can type /goal).
- Live?: merged to main and pushed. ANTHROPIC_API_KEY confirmed in Vercel (Production).
- Left / next: step 3, Send for the final report (plan first), then TEM results; step 4
  safety gate; proposed weekday /schedule check not created.
- Questions: none.

---

## 2026-12-13: Keep a copy of each photo on the tech's phone
- Built: "Keep a copy on this phone" on the photo screen, on by default, can be turned
  off on each phone. The copy starts inside the Save photo tap: Android phones and
  computers download the cleaned copy (no location); an iPhone opens the share sheet
  and the tech taps Save Image (Apple's rule: the app can't tap it), and the save waits
  for the sheet. A failed copy is said and the photo waits for another tap; closing the
  sheet still saves the photo. One share-or-download helper now serves this and Send
  signed PDF.
- Commits / migrations: 04c3df8, db65777, 1da2657; no migration.
- Review routine: 483 unit tests pass/1 skip; browser test (live database, test tech):
  Android route downloads the cleaned copy and saves; setting turns off and is
  remembered. /code-review 8 findings, all fixed; /security-review no findings.
- Live?: merged to main and pushed.
- Left / next: the owner tests the iPhone share sheet on a real iPhone; Send for the
  final report; TEM results; safety gate; field test. Owner adding ANTHROPIC_API_KEY in Vercel.
- Questions: none.

---

## 2026-12-13: Photo holding folder, tighter
- Built: a held photo's path must use real-shaped ids; only an active member of the
  firm, in their own open visit, can upload, see or delete held photos; removing someone
  on the Team page deletes their unsaved photos; clearer "can't upload" message.
- Commits / migrations: 5cfdd60, c870a3e; migration
  20261213000028_photo_holding_folder_tighter applied live (Security Advisor: nothing new).
- Review routine: 483 unit tests pass/1 skip; rolled-back SQL test passed (who can
  upload and who can see a held file); /code-review 5 findings, all fixed;
  /security-review no findings.
- Live?: merged to main and pushed.
- Left / next: "Keep a copy on this phone" (branch photo-copy, review fixes in
  progress); Send for the final report; TEM results; safety gate; field test.
- Questions: none.

---

## 2026-12-13: Photo cleaning tightened (photo audit)
- Built: the phone's cleaning and the server's check now close every gap the audits found:
  JPEG keeps only the blocks a picture needs (rare markers dropped and refused), a colour
  profile only if it is a real one (full tag layout, reserved bytes empty), Adobe's colour
  flag only with standard values, one exact orientation-only Exif, fixed-size blocks at
  their size; PNG keeps picture and colour chunks only at standard sizes with correct
  checksums, and drops iCCP. A saved photo's file is never overwritten on a retry; a
  failed save removes its file; check-out removes every file no saved photo uses; an id
  clash is refused, never a false "Saved". Left by design (crafted files only): the
  picture data itself, a real profile's tag text, fixed PNG colour values.
- Commits / migrations: 2d3731f, 22ae748, a396c0c; no migration.
- Review routine: 483 unit tests pass/1 skip; types and lint OK; all 14 colour profiles on
  a Mac pass; browser test (live database, test tech): photos full size with no GPS, HEIC
  refused, deleted photo's file gone, a stray file removed at check-out. /code-review: 7
  findings, all fixed. /security-review: no new findings; older gaps it raised closed.
- Live?: merged to main and pushed.
- Left / next: storage rule tightening (stricter photo name, active members only) on its
  own branch; Send for the final report; TEM results; safety gate; field test. Owner to
  add ANTHROPIC_API_KEY in Vercel.
- Questions: none.

---

## 2026-12-13: Final report (hybrid: code for facts, Claude for the description)
- Built: a job's final report in the firm's layout, from the signed daily logs.
  Report wording page (admins type the firm's standard paragraphs and state
  sentences once). Report screen for the office and the job's techs: what's missing,
  leave a visit out with a reason (office), the letter, "Draft the description with
  Claude" (every sentence names its records; tap to see them), edit a section,
  "Ask Claude to change it" (shown first, kept only on Keep; Claude can't add facts),
  red sentences block signing, a sample at or over 0.01 f/cc outside clearance is
  flagged amber for the reviewer, full version history. Reviewers and admins sign
  (titles under their name); every signed copy downloads as Word and PDF with each
  signed daily log appended and the visits left out listed.
- Commits / migrations: e521770 … 3aea471; migrations 20261213000025_final_reports,
  20261213000026_report_visit_exclusions, 20261213000027_report_titles_editable
  applied live (Security Advisor: only the expected notes). New package:
  @anthropic-ai/sdk 1.14.0 (Claude Opus 5.5).
- Review routine: 472 unit tests pass/1 skip; types and lint OK; rolled-back SQL tests
  passed for all three migrations; browser test (local build, live database, test
  accounts): wording, leave out, letter, Claude draft in 18 s, red sentence, Ask
  Claude + Keep, sign, Word + PDF; screenshots in
  ~/Documents/OneField-reports/screenshots/final-report/. Bugs found and fixed: the
  wording form emptied after a problem; a draft right after another save wasted a
  Claude request; sentences looked like buttons; titles couldn't be saved.
  /code-review: 10 findings, all fixed. /security-review: no findings.
- Live?: merged to main and pushed. Drafting on the live app needs ANTHROPIC_API_KEY
  in Vercel (the owner adds it).
- Left / next: Send for the final report (note who sent it, like daily logs); two low
  photo loose ends from the photo audit; TEM results entry; safety gate; field test.
- Questions: the firm's real wording goes on the Report wording page (owner or IH).

---

## 2026-12-13: PDF and Send signed PDF
- Built: every visit downloads as a PDF too (same pages as the Word file; draft until
  signed; signed copies show Reviewed by, the signature and the time). "Send signed
  PDF" (reviewers and admins, when signed as the visit is now) opens the phone's
  share sheet with the PDF attached; on computers the PDF downloads and a new email
  opens. OneField notes who sent which signed copy, how and when, never to whom.
  Each signed copy has Word and PDF links. A character the PDF font can't print
  stops the PDF with a message (the Word file still works).
- Commits / migrations: 17039b3, 24b72fb, 423b8fa, 8685208, 9efa254; migration
  20261213000024_report_shares applied live (Security Advisor: nothing new). New
  packages: pdfmake 0.3.14, fontkit 2.0.4.
- Review routine: 446 unit tests pass/1 skip; types and lint OK; rolled-back SQL test
  passed; browser test at iPhone size (share sheet, cancel, computer download + email,
  signed out, tech has no Send), screenshots in
  ~/Documents/OneField-reports/screenshots/pdf-send/. /security-review: no findings.
  /code-review: 7 findings, all fixed (main one: an expired sign-in could have
  attached the sign-in page instead of the PDF). Browser re-test found a stuck
  button label, fixed.
- Live?: merged to main and pushed.
- Left / next: real iPhone photo test (owner's phone); a real share-sheet send from
  an iPhone. A visit with a TEM sample can't be signed until TEM results can be entered.
- Questions: none.

## 2026-12-13: Reviewer sign-off
- Built: reviewers and admins save a signature once (typed name written in cursive,
  or drawn) and sign a visit's daily log and data sheet with one tap after "Sign as
  (name)?". Signing freezes a copy: the download is the signed copy (no draft mark;
  footer "Reviewed by: initials", signature, signed time in the signer's time zone).
  A later change shows "Changed since signed: sign again"; every signed copy stays
  downloadable as signed. Blocked while anything is missing (uncounted samples,
  results not worked out, TEM not back, listed problems). Techs can't sign.
- Commits / migrations: 0f5cc6d, 6cf2ff4, bec551c, 2ea1acb, 62c0ed9; migration
  20261213000023_report_signoffs applied live (Security Advisor: nothing new).
- Review routine: 442 unit tests pass/1 skip; types and lint OK; rolled-back SQL test
  passed twice; browser test at iPhone size (blocked, set up signature, sign, changed
  since signed, old copy kept, tech blocked), screenshots in
  ~/Documents/OneField-reports/screenshots/sign-off/. /security-review: one note
  (real name in an example) fixed. /code-review: 9 findings, all fixed. Browser test
  found 2 display issues (file name date, link layout), fixed.
- Live?: merged to main and pushed.
- Left / next: PDF with "Send signed PDF" (share sheet with the file attached);
  real iPhone photo test. A visit with a TEM sample can't be signed until TEM results
  can be entered.
- Questions: none (typed name vs profile name left as is until field testing).

## 2026-12-12: Shorter words on field screens
- Built: wording review: ~20 field sentences cut to what the tech needs; one "Back
  where you left off." for every restored form; no "flagged for the reviewer" tails;
  removed the out-of-date 2/3/4 clearance sentence on Start a sample; field headings
  in normal case, darker and larger for sun (office screens unchanged).
- Commits / migrations: d95d377; no migration.
- Review routine: 436 unit tests pass/1 skip; lint and types OK; before/after
  screenshots in ~/Documents/OneField-reports/screenshots/2026-12-12 Shorter words/.
  /code-review: no findings. /security-review not run: wording and CSS only.
- Live?: merged to main and pushed.
- Left / next: reviewer sign-off with a drawn signature; PDF; real iPhone photo test.
- Questions: none.

## 2026-12-12: Easier field screens (jump around, plain words)
- Built: from a first-timer walkthrough: quick actions always at the bottom of the
  visit screen (Note, Photo, Sample, Check out); a stopped area has its own Fix and
  check again button; every part of a work area's setup is tappable (folded into
  "All parts of setup" on step screens); numbered jump-to-part and Finish later in
  the briefing and inspection (saving opens the part to fix); unfinished briefings
  listed; one tap starts a listed work area; plain words (− / + sign with why,
  skip-items hint, today's work, counts can wait, HEIC with the setting fallback).
  Manometer keeps no default sign (stored as typed).
- Commits / migrations: 6294045, 74b69a1, dc1d31a; no migration.
- Review routine: 436 unit tests pass/1 skip; lint and types OK; browser-checked at
  iPhone size (screenshots in ~/Documents/OneField-reports/screenshots/2026-12-12
  Easier field screens/). /security-review: no findings. /code-review: 9 findings,
  all fixed.
- Live?: merged to main and pushed.
- Left / next: reviewer sign-off with a drawn signature; PDF; real iPhone photo test.
- Questions: none.

## 2026-12-12: PCM data sheet; first full browser test run
- Built: the PCM data sheet as page 2 (landscape) of the visit's Word download, in
  the firm's template layout (not Excel): every number from the app's calcs, flows
  "pre / post", "Not counted yet", COMMENTS for drift, missing values, entered-later
  times, below-blank and not-below-0.01 results. Browser test tools (tests/e2e:
  Playwright with the Mac's Chrome, made-up @example.test people and a test job in
  Test firm, one-time sign-in links, slow-4G timing). Owner confirmed the daily log
  layout matches the firm's.
- Test run (owner asked Claude to test itself): full fake visit at iPhone size passed
  (setup, failing manometer → re-check, samples + counts, photo GPS removal verified
  in storage, delete/replace, notes, check-out, visit details, Word download correct,
  dashboard, reviewer view, other tech 404). Slow 4G: tap 0.05 s, save 0.8 s, screens
  ~0.6 s. Found and fixed: "Before saving" problems hidden under the bottom buttons
  (now scroll into view, every attempt, 16 forms); photo sizes "0.0 MB". Screenshots:
  ~/Documents/OneField-reports/screenshots/2026-12-12 Test firm run/.
- Commits / migrations: e7487e9, c81ed6b, 46eaa88, a78636c, 7548670; no migration.
  New dev package @playwright/test 1.56.1.
- Review routine: 433 unit tests pass/1 skip; lint and types OK. /security-review:
  no findings (twice). /code-review: data sheet 8 fixed; test tools/forms 8 fixed.
  Not re-run after the last fixes: the browser flow (the slow-4G script changed).
- Live?: merged to main and pushed.
- Left / next: a real iPhone photo (HEIC, camera); reviewer sign-off with a drawn
  signature; PDF; AI rewording.
- Questions: none.

## 2026-12-12: Daily log (step 1)
- Built: "Download daily log (Word)" on the visit record after check-out and visit
  details, in the firm's layout (Test job F): firm name, "Asbestos Monitoring Project
  Daily Log", Date, Client, Project, Work Location, Industrial Hygienist; Time | Notes
  ("1500"); Reviewed by; Page x of y; "Draft: not yet reviewed". Rows only from
  recorded data (arrival/departure from the visit details' on-site times, briefing,
  scope, inspection with tapped items only, re-checks, sample starts/stops, notes
  word for word, entered-later marked). Lunch, hours, mileage, expenses stay in the
  app (owner). Missing things (full name, pump stop, material row, reason) are listed
  to fix instead of the download.
- Commits / migrations: b918528, d6ab8ca; no migration. New package docx 9.5.1.
- Review routine: 421 unit tests pass/1 skip; lint and types OK. /security-review: no
  findings. /code-review: 10 findings, all fixed. NOT run: screenshot, slow-4G
  (Test-firm run).
- Live?: merged to main and pushed.
- Left / next: Test-firm run; then the Excel PCM data sheet, PDF, AI rewording
  (wording only), reviewer sign-off with a drawn signature.
- Questions: does the sample Word file match the firm's real log closely enough?

## 2026-12-12: Photos on a visit
- Built: "Add photo" on the visit screen (2 steps: take or pick; where on site, work
  area, time). Full size; GPS and every other hidden detail cut out on the phone
  without re-drawing (orientation and colour data kept). The phone uploads to a
  private holding folder; the server checks the file and alone writes the real
  photo and its record with the Supabase secret key (server-only), so the check
  can't be skipped. Time from the photo, editable with a reason (entered later; the
  photo's own time kept beside it); photos up to a day before check-in allowed.
  The taker can delete, or delete and take a replacement, while the visit is open
  (record kept: removed by, when). Office sees photos on the visit record (10-minute
  links). Not in monitoring/clearance reports (pilot reports have none).
- Commits / migrations: 8cfa387, b1458af, 9572646, fa2e833; migration
  20261212000022_visit_photos applied live. New env var SUPABASE_SECRET_KEY (owner
  added in Vercel Production + Preview and .env.local).
- Review routine: 404 unit tests pass/1 skip (photo-file, what-users-try); lint and
  types OK. tests/db/visit_photos.sql passed in a rolled-back trial (twice; nothing
  persisted). /security-review: 1 MEDIUM (a tech could skip the server's GPS check
  with their own login) fixed with server-only writes. /code-review: 10 findings, 9
  fixed, 1 by owner decision (photos before check-in allowed). Supabase Security
  Advisor: remove_visit_photo callable by signed-in users (intended; it checks the
  taker and open visit). NOT run: screenshots, slow-4G, real iPhone (Test-firm run).
- Live?: merged to main and pushed.
- Left / next: Test-firm run (owner checks out of the open 11-28 visit first): real
  iPhone photo, screenshot, 10+ MB, delete/replace. Then the daily report.
- Questions: none.

## 2026-12-12: Dashboard sampling shortfalls
- Built: "Needs attention" lists each visit checked out in the last 7 days that's
  short of its sampling minimums (first shortfall, "+n more"), linking to the visit.
  Same wording as check-out (`visitShortfallLines`); workers by initials only; a
  visit with nothing to check (e.g. mold) is never listed; a visit that can't be
  checked says so instead of breaking the page. Warn only; drops off after 7 days
  until reviewer sign-off exists.
- Commits / migrations: 9190e4a, d397862; no migration.
- Review routine: 386 unit tests pass/1 skip; lint and types OK. /security-review: no
  findings. /code-review: 4 fixed (no-minimums listed every visit incl. mold; late
  check-outs missed; one bad visit broke the page; untested logic in lib/db), 2
  accepted (a few queries per recent visit; work areas from the visit's briefings).
  NOT run: screenshot, slow-4G (Test-firm run pending).
- Live?: merged to main and pushed.
- Left / next: owner saves 2/2/2 on the Minimums page; Test-firm run (owner checks
  out of the open 11-28 visit first). Next feature: photos, then the daily report.
- Questions: none.

## 2026-12-12: Final clearance minimum is 2 at any size
- Built: the IH's answer recorded: at least 2 final clearance samples whatever the
  containment size, no cut-offs; the IH takes more if they choose. CLAUDE.md,
  decisions, the skill and the firm profile (outside the repo) say 2; open question
  closed. Owner's choice: keep the three size bands as a firm setting (other firms
  may use them); the pilot firm sets all three to 2 on its Minimums page.
- Commits / migrations: 1a861d0, 45ba6f7; no migration, no code change.
- Review routine: 377 unit tests pass/1 skip. /code-review and /security-review not
  run: docs and the skill's example only, no code.
- Live?: merged to main and pushed.
- Left / next: owner saves 2/2/2 on the Minimums page; Test-firm run (owner checks
  out of the open 11-28 visit first); invite the IH to Test firm with a test job.
- Questions: none.

## 2026-12-12: Final clearance skill; IH answers on stopping work
- Built: `/final-clearance` (Claude Code skill) drafts the firm's PCM final clearance
  (Word) from a visit's daily log and data sheet: rows confirmed with the owner, every
  number from the app's own code (`lib/checks/final-clearance.ts`,
  `scripts/clearance-calc.mjs`), stop flags mean no letter, draft unsigned and marked
  "not for the client". Firm profile and reports live outside the repo. Dry run on
  Test job D passed. IH answers recorded: no manometer stops work; problem checklist
  item and failing hourly reading only flag. New `docs/open-questions.md`: clearance
  minimums by size (app keeps 2/3/4; IH said "minimum is 2 no matter what", message
  cut off).
- Commits / migrations: 0ba6b5c, 0b52629, 33dc03b, d6b556f; no migration.
- Review routine: 377 unit tests pass/1 skip; lint and types OK. /security-review: no
  findings (local-only scripts, no routes or database). /code-review: contaminated
  blank could pass, one flow copied into the other, logic duplicated the app's: all
  fixed; not re-run after the fixes. No screens changed, so no screenshots or slow-4G.
- Live?: merged to main and pushed (the skill runs locally, not in the app).
- Left / next: the IH's full answer on clearance minimums; Test-firm run (owner checks
  out of the open 11-28 visit first); invite the IH to Test firm with a test job.
- Questions: clearance minimums: is 2 the floor for every size with more for bigger
  containments, or always 2?

## 2026-11-29: IH field changes step 3 (reviewers do field visits)
- Built: no database change: anyone assigned to a job (tech, reviewer, admin) already
  does the whole visit under the same rules; now proven by tests/db/reviewer_visits.sql.
  Wording: "Assigned people" (with each person's role, and "no longer in the firm"),
  "Person assigned/removed", "Hours by person", "No one is assigned to do the visits
  yet". Drawn signature moved to the reviewer sign-off feature.
- Commits / migrations: 37cb034, e977df0; no migration.
- Review routine: 367 unit tests pass/1 skip; lint and types OK;
  tests/db/reviewer_visits.sql passed in a rolled-back trial (assigned reviewer does a
  whole visit; unassigned refused; can't write into a tech's visit). /security-review:
  no findings. /code-review: no bugs; 5 of 6 nits fixed (internal "tech" code names
  left for a later rename). NOT run: screenshots, slow-4G (Test-firm run pending).
- Live?: merged to main and pushed.
- Left / next: Test-firm run (owner checks out of the 11-28 visit first): worker test
  plus screenshots, slow-4G and browser checks for all three IH steps. Then:
  dashboard shortfall flags, photos, daily report.
- Questions: none.

---

## 2026-11-29: IH field changes step 2 (a failing manometer stops work)
- Built: with containment, work is authorized only on a passing reading; a failing
  reading or "no manometer on site" saves as work stopped (reason worked out from the
  reading) and the visit screen shows it. "Fix and check again": cause, fix, new
  reading (entered later allowed); a passing one can authorize work; every attempt
  kept and shown at its own time on the daily report. The same screen authorizes work
  after any other "not yet" (no way to before). No reading asked without containment.
  Problem checklist items still only flag. CLAUDE.md manometer line updated.
- Commits / migrations: fee0741, 03483eb; migration 20261129000021_work_rechecks
  applied live.
- Review routine: 367 unit tests pass/1 skip; lint and types OK;
  tests/db/work_rechecks.sql and the inspection checks of tests/db/morning_setup.sql
  passed in rolled-back trials before and after applying; Security Advisor and
  signed-out checks after applying. /security-review: no findings. /code-review: 10
  fixed (re-check rule could answer about another tech's inspection; no entered-later;
  daily report timing; lost "not yet" reason; wording). NOT run: screenshots, slow-4G,
  browser check (needs a visit in progress): planned on the Test-firm job.
- Live?: merged to main and pushed.
- Left / next: step 3 (reviewer visits: check + relabel). Hourly checks with the
  manometer aren't built yet; when they are, a failing timed reading should stop work
  the same way.
- Questions: none.

---

## 2026-11-29: IH field changes step 1 (pre-work checklist additions)
- Built: every new pre-work inspection starts with the crew (licensed yes/no,
  "no" flagged; number of workers 1-200, typed). One tap per setup box: decon unit,
  signage, windows/vents/ducts/light fixtures/sprinkler heads sealed, negative air
  machines, exhaust; these replace the two combined boxes. Old inspections keep
  their old bullets. Drafts left on a phone before the change keep their answers and
  restart at the crew screen.
- Commits / migrations: 490b4bc, e5c1f2c; migration 20261129000020_pre_work_checklist
  applied live.
- Review routine: 358 unit tests pass/1 skip; lint and types OK;
  tests/db/pre_work_checklist.sql and the updated tests/db/morning_setup.sql passed
  in rolled-back trials before and after applying; the 2 saved inspections unchanged;
  Security Advisor and signed-out check after applying. /security-review: no findings.
  /code-review: 5 fixed (old drafts crashed the crew screen or saved "not licensed"
  by default; duplicate message; file size). NOT run: screenshots, slow-4G, browser
  check (owner's real visit is open): planned on the Test-firm job.
- Live?: merged to main and pushed.
- Left / next: step 2 (a failing manometer blocks work authorization; "Fix the
  pressure" re-check; "no manometer" also blocks; no reading asked without
  containment), step 3 (reviewer visits). Drawn signature moved to reviewer sign-off.
- Questions: none.

---

## 2026-11-29: Cap on new workers (closes the step 4 security finding)
- Built: a tech can add at most 10 new workers on one job in any 24 hours; at the
  limit every typed worker is refused the same way (matches included), so a guessed
  SSN last 4 can't be confirmed. Picking from the job's list never counts or blocks.
  Plain-words message; the refusal is a logged failed save. Fixed for every firm.
  Also: worker keys confirmed in Vercel Production and redeployed (Preview has none:
  safe, refuses new workers).
- Commits / migrations: d1d17a8, 5d4632e; migration 20261129000019_worker_cap
  applied live.
- Review routine: 350 unit tests pass/1 skip; lint and types OK;
  tests/db/worker_cap.sql passed in rolled-back trials before and after applying;
  step 4 worker-add checks re-run; Security Advisor: only the 2 known warnings;
  signed-out add_job_worker refused (42501). /code-review and /security-review both
  found the first version still answered guesses at the limit: fixed. Also fixed:
  "today" wording, lock no longer depends on trigger name order. NOT run: two adds
  at the same moment (needs two connections); no screen changed, so no screenshots.
- Live?: merged to main and pushed.
- Left / next: end-to-end worker test on a Test-firm job (owner checks out of the
  11-28 visit first); accepted for now: a worker saved for a sample whose save then
  fails still counts toward the cap.
- Questions: none.

---

## 2026-11-29: Air samples step 4 (personal samples and worker identity)
- Built: BZ/EX samples name their worker ("Which worker?": pick by initials or
  New worker with full name and SSN last 4; a full SSN is refused). Name and last
  4 encrypted on the server (AES-256-GCM, WORKER_DATA_KEY) in their own table:
  techs add, can't read; reviewers/admins read via "Show worker names" on the daily
  report preview, every view logged. Same worker matched per job by keyed hash
  (WORKER_MATCH_KEY). Excursion-per-worker check. Admin "Worker data" page:
  deletion schedule (none set = nothing deleted) and view log; daily pg_cron job
  deletes due identities and keeps the samples. Field screens show initials
  (owner's choice; CLAUDE.md line updated).
- Commits / migrations: 688d335, 76b17b7, c967572; migration
  20261129000018_worker_identity applied live; pg_cron enabled, job
  delete-due-worker-identities daily 07:17 UTC.
- Review routine: 347 unit tests pass/1 skip; lint and types OK;
  tests/db/worker_identity.sql passed in rolled-back trials before and after
  applying; Security Advisor: only the 2 known warnings; new tables refuse signed-out
  requests on the live API. /security-review clean (noted: an assigned tech could
  confirm a name + last-4 guess through matching; brute force, later: limit new
  workers per visit). /code-review 9 findings fixed. NOT run: screenshots and slow-4G.
- Live?: merged to main and pushed. The two keys were made into .env.local
  (never shown); at merge time they were NOT yet in Vercel, so the live app
  refuses new workers ("setup isn't finished") until the owner adds them.
- Left / next: owner adds WORKER_DATA_KEY + WORKER_MATCH_KEY to Vercel (Production
  + Preview) and a password manager; dashboard shortfall flags; limit new workers
  per visit; then the IH field changes, photos, daily report.
- Questions: none

## 2026-11-29: Air samples step 3 (sampling minimums)
- Built: "Sampling minimums" card per work area on the visit screen: the tech taps
  today's work (Prep work / Abatement / Final clearance; "Same as last visit"),
  each rule shows its count against what's needed, the IH can change a minimum
  "today only" or "rest of this job" with a reason. Check-out warns with every
  shortfall (never blocks); the daily report preview shows them and every change.
  Admin page "Sampling minimums" (numbers, change, history); each visit uses the
  version in place when it started. Clearance verdict uses the settings.
- Commits / migrations: 65d6d12, 8c7ca18; migration 20261129000017_sample_minimums
  applied live (pilot firm and Test firm start with the pilot defaults; new firms
  start with none and are flagged until their admin saves them).
- Review routine: 326 unit tests pass/1 skip/1 todo; lint and types OK;
  tests/db/sample_minimums.sql passed before and after applying (rolled back);
  Security Advisor: only the 2 known warnings; new queries checked on the live API.
  /security-review clean. /code-review 9 findings fixed. NOT run: screenshots and
  slow-4G (Test firm has no jobs).
- Live?: merged to main and pushed.
- Left / next: step 4 personal samples with encrypted worker identity (plan
  first; then the excursion-per-worker check); dashboard flags for shortfalls.
- Questions: none

## 2026-11-29: Air samples step 2 (fiber counts)
- Built: Enter count / Count again on each stopped PCM sample (fibers in halves,
  fields 100 unless changed); the sample's tech (also after check-out) or the
  reviewer/admin counts; a recount is a new entry with a reason (first kept, newest
  used, reviewer sees all). Each sample shows f/cc with the working, "<0.01",
  blanks "NFO"; no counted field blank → no number, a flag. Final clearance per
  work area: passes only with enough samples for the containment size (pilot 2/3/4)
  and all PCM results below 0.01; TEM waits for the lab.
- Commits / migrations: 5a02db6, 6c14942, e79d6a1; migration
  20261129000016_sample_counts applied to the live database.
- Review routine: 307 unit tests pass/1 skip; lint and types OK; database test
  tests/db/sample_counts.sql passed before and after applying (rolled back);
  Security Advisor: only the 2 known warnings. /security-review clean. /code-review
  8 findings fixed. NOT run: screenshots and slow-4G (Test firm has no jobs).
- Live?: merged to main and pushed.
- Left / next: step 3 minimums as firm settings (today's clearance minimum uses
  the pilot defaults in code), step 4 personal samples with encrypted worker identity.
- Questions: more f/cc worked examples from the pilot firm's IH.

## 2026-11-29: Air samples step 1 (samples and pumps)
- Built: firm sample-type list (FB/BG/EV/AB/IWA/BZ/EX/FC seeded); Start a sample
  (type + PCM/TEM → where → containment SF for the first FC of a work area → flow +
  Calibrated now → Start pump; field blank has no pump); Stop pump with post flow;
  minutes/litres with the working; IDs MMDDYY-NN given by the database per job and
  day, a reused ID refused; flags (no/late calibration, drift >5%, entered later);
  check-out warns on running pumps; stop after check-out (entered later); samples on
  the daily report preview.
- Commits / migrations: 4160bb7, 56f2d1d; migration 20261129000015_air_samples
  applied to the live database.
- Review routine: 270 unit tests pass/1 skip; lint and types OK; database test
  tests/db/air_samples.sql passed on the live database (rolled back, nothing left);
  Security Advisor: only the 2 known warnings, nothing new. /security-review clean.
  /code-review 8 findings fixed. NOT run: screenshots and slow-4G check (Test firm
  has no jobs; doing it means permanent add-only visit/sample records).
- Live?: merged to main and pushed.
- Left / next: step 2 analysis screen (f/cc calc already on branch air-samples-2),
  step 3 minimums, step 4 personal samples with encrypted worker identity.
- Questions: more f/cc worked examples from the pilot firm's IH.

## 2026-11-28: Asbestos type N/A
- Built: an N/A button beside "Asbestos type and %" on the job page, document review
  and on-site scope forms. Only fills an empty box; text saved exactly as typed; a
  bare "NA" stays as typed (lab "not analyzed"); card shows "Asbestos type: N/A".
  Category unchanged (owner).
- Commits / migrations: merge of asbestos-type-na; no migrations.
- Review routine: 253 tests pass/1 skip; lint, types, build OK; browser check (job
  page, nothing saved). /code-review 6 findings fixed. /security-review not required.
- Live?: merged to main and pushed.
- Left / next: air samples (plan + layout first).
- Questions: none

## 2026-11-28: Test set from the pilot firm's jobs (Test job A retired)
- Built: tests from Test jobs B, D, E, F, G only; Test job A's scan, tests, suite
  numbers and address removed. New survey reader for the pilot firm's layout (real G
  survey: 16 ACM + 2 trace, categories from conclusions, no quantities, summary vs
  inventory mismatch flagged, trace rows unticked); paragraph reader kept for other
  firms (owner's choice). CLAUDE.md required cases rewritten from B-G with the IH's
  new sampling minimums. Orphan-file cleanup script (owner runs it).
- Commits / migrations: merge of pilot-test-set; no migrations. Test firm kept.
- Review routine: 249 tests pass/1 skip; real G survey read end to end; lint, types
  OK. /security-review clean; /code-review 10 findings, 9 fixed, 1 known limit
  (inventory columns run together in the PDF text).
- Live?: merged to main and pushed.
- Left / next: air samples (plan + layout first). Owner may run the cleanup script.
- Questions: none

## 2026-11-28: Virginia DOLI and residential jobs
- Built: "Not needed: Residential" also hides the Virginia DOLI warning (IH: DOLI
  doesn't apply to residential). Other reasons keep DOLI required, with its date
  box shown. "Residential" only from its button. IH answer recorded for later:
  apartment buildings over 4 units: each unit its own containment and clearance.
- Commits / migrations: merge of doli-residential; no migrations.
- Review routine: tests 229 pass/1 skip; lint, build OK. /code-review 5 findings
  fixed. /security-review not required (no DB, sign-in, routes, uploads).
- Live?: merged to main and pushed.
- Left / next: air samples when the IH answers the sample questions (per-unit
  clearance for apartment buildings).
- Questions: none

## 2026-11-28: Notifications and permits "not needed"
- Built: per job, Needed (default) / Not needed with a reason (Residential, or
  typed). Not needed hides the NESHAP warning; the reviewer sees the reason and
  who marked it, when (stamped by the database). Saved dates kept. The Virginia
  DOLI warning for friable material stays until the IH confirms.
- Commits / migrations: migration 20261128000014_notices_not_needed applied to
  the live database (3 columns on jobs + trigger); merged from notices-optional.
- Review routine: tests 226 pass/1 skip; tests/db/notices_not_needed.sql passed
  on the live database (rolled back, nothing left); Security Advisor unchanged
  (2 known notes). /security-review clean; /code-review 6 findings fixed.
- Live?: merged to main and pushed.
- Left / next: ask the IH: Virginia DOLI on residential jobs; apartment buildings
  over 4 units. Daily report to print "Notifications: not required (reason)".
- Questions: the two IH questions above.

## 2026-11-28: Material cards and firm dashboard
- Built: (1) job page material list is one card per material, grouped by work
  area with counts; Delete asks first; half-stated quantities flagged.
  (2) Firm dashboard (Home → Dashboard, admins and reviewers): On site now;
  Needs attention (14+ h check-ins, visits without details, failed saves for
  admins, setup warnings); Hours by tech for this and last week from saved visit
  details only, week from the reader's own date. Refresh to update (no Realtime).
- Commits / migrations: merges of material-cards and firm-dashboard; no migrations.
- Review routine: tests 216 pass/1 skip; lint, build OK. Screenshots in Chrome
  (not iPhone size: Chrome min ~500 px). /code-review: 6 + 10 findings, all fixed.
  /security-review (dashboard): clean. Speed not measured (no field screens).
- Live?: merged to main and pushed.
- Left / next: owner checks both on the phone. Air samples once the IH answers.
- Questions: none

## 2026-11-28: Late reviews for final clearance job types
- Built: fixes from /code-review: a clearance type for the wrong state is refused
  at creation; uploaded documents use the same job-type rule as quick job
  (clearance → VA/MD type); "monitoring" + "clearance" together → office picks;
  asbestos types listed by name. Owner chose: no keyword → monitoring.
- Commits / migrations: 0411bdd + decision; no migrations.
- Review routine: security review of 6e351e9..285dac3 clean (only widens allowed
  types; live constraint matches; RLS on; Advisor unchanged). /code-review: 6
  findings, all fixed or decided. Tests 198 pass/1 skip; lint, build OK.
- Live?: merged to main and pushed.
- Left / next: firm dashboard plan; material table cramped on phones.
- Questions: none

## 2026-11-28: Sign-in links open where they were requested
- Built: a sign-in link from the login page opens on that copy of the app (live,
  or the owner's Mac); invitations always open on live; previews get live links.
  Addresses come from settings (APP_URL, LIVE_APP_URL), never the request.
  Supabase templates now use {{ .RedirectTo }}; Redirect URLs are only
  http://localhost:3000/** and http://localhost:3000.
- Commits / migrations: 272fdaa, 959b352, docs fix; no migrations. Vercel:
  APP_URL (prod+preview = live), LIVE_APP_URL added.
- Review routine: tests 184 pass/1 skip; owner's Mac test passed (confirmed in
  Supabase logs). /security-review found a real hole: the preview wildcard
  *-onefield1.vercel.app let other people's Vercel sites receive sign-in tokens.
  Removed from Supabase (no links had gone there), code and docs; final
  /security-review clean. /code-review findings fixed.
- Live?: merged to main and pushed.
- Left / next: owner checks live sign-in once after deploy. Material table on
  the job page is cramped on phones. Firm dashboard plan is next.
- Questions: none

## 2026-11-28: Final clearance job types (VA and MD)
- Built: "Type of job" now lists Asbestos project monitoring, Asbestos final
  clearance (PCM) (VA), Asbestos final clearance (PCM) (MD), Mold assessment, on
  all three new-job screens. Clearance jobs get monitoring's notice checks; a VA type
  on an MD job (or the reverse) is flagged. Quick job reads "asbestos ... clearance"
  plus VA/MD into the matching type.
- Commits / migrations: branch clearance-job-types; migration 0013
  clearance_job_types (widens the allowed types) applied to the live database.
- Review routine: unit tests 184 pass/1 skip (8 new), type check, lint, build OK;
  tests/db/job_types.sql passed on the live database (rolled back); Security Advisor
  unchanged (2 known notes). Not run: /code-review and /security-review (commands not
  available in this session; diff reviewed by hand), screenshots (needs sign-in),
  speed (no new field screen).
- Live?: merged to main.
- Left / next: what a clearance job changes in the field (sample minimums, clearance
  letter), once the pilot firm's IH answers the sample questions.

## 2026-11-28: Burnt orange theme and look pass
- Built: brand colour burnt orange #BE5103 (links/small text #953F02); passed is
  green, flagged is gold, problems/not saved are red. Every office message is a
  flag with an icon. Login/home use the shared styles. Office text at least 15 px,
  keyboard focus outline, one orange main button per screen.
- Commits / migrations: 3219aa7, c4015cc, e00438e, b1bce60, 7c3e80e, review fixes;
  merged from branch burnt-orange-theme. No migrations.
- Review routine: tests 176 pass/1 skip (16 new readability checks), type check,
  lint, build OK. Screenshots: login, home, jobs, job page, new job, quick job,
  team. Field screens NOT screenshotted (needs a test visit in the live database;
  the log is add-only). /code-review: 5 small findings, all fixed.
  /security-review not run: no database, sign-in, upload or AI changes.
  Speed: CSS only, not measured.
- Live?: merged to main and pushed.
- Left / next: owner to check field screens on the next test run. Added to the
  list: (1) sign-in links always open the live site; the app should pass its own
  address (sign-in change: own plan + /security-review; owner said yes to adding
  it); (2) job page material table is cramped at phone width.
- Questions: none

## 2026-11-28: Run on the owner's Mac, Supabase skills
- Built: the app runs on the owner's Mac (`.env.local` with the public Supabase
  address and key, `npm install`, `npm run dev` at localhost:3000). Installed
  Supabase's two Claude skills. CLAUDE.md migration rule now also forbids running
  schema SQL directly, because the Supabase skill suggests that.
- Commits / migrations: e3963c8 (skills), this commit (rule wording); no migrations
- Review routine: not needed, no app code changed. Tests: 160 passed, 1 skipped.
- Live?: pushed to main; no change to the live app
- Left / next: local copy of the database (Docker + Supabase CLI) before real data,
  to be planned; check Supabase allows sign-in links back to localhost:3000
- Questions: none

