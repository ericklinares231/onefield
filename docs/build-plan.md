# Build plan: what's left before the first field test

The order the owner chose (2026-12-13): finish the program, then field-test, with the
installable app last. Each step goes through the review routine in CLAUDE.md. Tick a
step when it merges; add new steps where the owner puts them. No real names.

## Done
- [x] Air samples, counts, minimums, worker identity (SSN last 4, encrypted).
- [x] Morning setup, pre-work checklist, manometer re-checks.
- [x] Photos (full size, location removed, time editable, delete or replace).
- [x] Daily log and PCM data sheet (Word, then PDF).
- [x] Firm dashboard (who's on site, needs attention, hours, sampling shortfalls).
- [x] Reviewer sign-off (saved signature, frozen signed copies).
- [x] PDF download and "Send signed PDF" (share sheet; never records the recipient).

## Next
1. [x] **Final report (drafted by AI, signed by the reviewer).** (Built 2026-12-13; Send for the final report still to add.) The job's final
   report in the firm's layout (letter, scope table, work practices, air sampling
   and results, conclusion; then every signed daily log and data sheet in date
   order). Every number and table from stored data; AI writes only the prose, only
   from what was recorded; anything missing is a flag, never a guess. The reviewer
   reads, edits the words, and signs; signed copy frozen like the daily log.
   Replaces the `final-clearance` skill stop-gap.
2. [ ] **TEM results entry.** A visit with a TEM sample can't be signed until the
   lab's TEM result can be entered.
3. [ ] **Safety gate before real data** (`docs/launch/launch-checklist.md`): backups
   and a restore test, rollback drill, error alerts, removing a tech cuts access,
   firm export, edge-case tests, an independent whole-codebase security review and
   /code-review, slow-4G speed check on every field screen.
4. [ ] **First field test**: one monitoring day with paper kept in parallel.

## Last
5. [ ] **Installable app without the App Store** (home-screen app). App name and
   icon, full screen, fit the iPhone notch and home bar; sign in with a 6-digit
   code from the email (on iPhone the emailed link opens Safari, not the installed
   app; the owner adds the code to the Supabase email template); an "Install
   OneField" page and banner (iPhone: Share > Add to Home Screen; Android: Install
   button); tests in Safari's engine (WebKit) and on the owner's iPhone. No offline
   caching of firm data. TestFlight ($99/year Apple account, 90-day builds) only if
   a firm asks for a "real" app later. App Store and enterprise certificates: no.
