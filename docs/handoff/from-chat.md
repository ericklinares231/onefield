# From the planning chat → Claude Code

The owner plans in a claude.ai chat and builds here. The chat writes decisions and
the next feature brief in this file (newest entry on top); the owner also pastes them
in. Read the newest entry at the start of every session. Same no-real-names rule as
the rest of the repo: roles and test-job labels only.

---

## 2026-12-13 (Sun, 11:55 pm): what's next (every .md reviewed)
Order chosen by the owner. Plan each step first and wait for the owner's yes; review
routine as usual. This entry is uncommitted: commit it on main by itself.
1. **Merge the open branches**: `photo-copy`, then `tighten-storage` (show migration
   20261213000028 and wait for a yes before applying it live).
2. **Agentic setup + coding rules** (config and docs only, branch `agentic-setup`):
   Stop hook `.claude/hooks/require-green.sh` (npm test + typecheck when code changed;
   at most 3 blocks per turn, counter in gitignored `.claude/state/`, then say TESTS
   FAILING); read-only subagents `spec-checker` and `security-checker` (preload the two
   Supabase skills; migration rule wins); `/ship-feature` skill that runs the existing
   review routine and stops before merge; "Proof before done" line. Add a "Coding
   discipline" section to CLAUDE.md: surgical changes (change only what was asked,
   match existing style, mention unrelated issues instead of fixing them), simplicity
   first, think first = review routine steps 1-2. Check `claude --version` is 2.1.139+
   and use `/goal` for each feature's finish line.
3. **Send for the final report** (note who sent it, how and when, never to whom, like
   daily logs), then **TEM results entry** (unblocks signing visits with TEM samples).
4. **Safety gate, the code parts** (`docs/launch/launch-checklist.md`): Playwright suite
   with a way for tests to sign in (double-tap, two tabs, sign-in links, full field
   flow); error alerts (Sentry, plan first); test that removing a tech cuts access on a
   signed-in phone; firm export; slow-4G check on every field screen; whole-codebase
   /code-review and /security-review. Add to `edge-case-tests.md`: 10-20 techs of one
   firm check in and save in the same minute; the phone keyboard covers the input being
   typed in; iPhone Larger Text on; pinch-zoom not disabled. End the checklist with
   "re-run to prove each fix" and a "still shaky" list.
- Propose (don't create) one weekday cloud `/schedule` check: tests on main, Supabase
  advisors, Vercel runtime errors, reported in from-terminal.md.
- Don't install the everything-claude-code plugin or run `npx unslop-anything`.
- Owner to-dos (not Claude Code): Supabase Pro, restore test, Vercel rollback drill,
  ANTHROPIC_API_KEY in Vercel, real iPhone photo test, share-sheet send from an iPhone.

---

## 2026-11-28 (Sat, evening): catch-up
1. The pilot firm's IH answered everything. Air samples are unblocked and go next
   after the test-set swap (ahead of photos).
2. Air samples: min 2 background in prep; 2 outside-containment area samples/day in
   abatement (type AB or EV); 1 excursion per worker with a personal sample;
   clearance minimum by containment size (firm setting): under 1,500 SF 2, under
   5,000 SF 3, 5,000 SF and up 4. Fibers/Field = fibers counted per 100 fields;
   results "<0.01", blanks "NFO". Sample IDs MMDDYY-NN, auto-numbered. Sample types
   are a firm-editable list (FB, BG, EV or AB, IWA, BZ, EX, FC). Each sample records
   PCM or TEM.
3. Pre-work checklist: add "crew licensed + number of workers"; setup check boxes
   (decon units, negative air machines, exhaust, signage, sealing of
   windows/vents/ducts/light fixtures/sprinkler heads). Usual setup varies per job:
   the tech enters it, no pre-fill table.
4. Manometer: a failing reading stops the job. No work authorization until a
   passing reading; the tech records the cause and the fix. Replaces the Nov 22
   flag-only rule for the manometer only.
5. Clearance jobs (later): no hourly logs; detailed final visual (material removed
   + where), passed or not, recleaning needed or not.
6. Dashboard: work week starts Monday (check it does). The reviewer signs on the
   phone (drawn signature) and must also be able to do field visits. Lunch, hours,
   mileage and expenses stay in the app, not on the printed log.
7. Real files (blank template, past jobs, inspection report):
   ~/Documents/OneField-pilot-files (folders 00, B–G + README). Never copy or commit
   them; build look-alikes with invented names.
8. Owner's decision: the pilot firm's jobs only. Retire Test job A everywhere. New
   set: B one-day monitoring + clearance, C mold, D and E VA clearances, F MD
   monitoring + clearance, G inspection report (62 bulk samples, no quantities,
   categories in the conclusions, trace rows, text PDF).
9. The pilot firm's jobs last one day: keep the multi-day features already built,
   test them on invented days, no new multi-day work.

**Next:** test set from the pilot firm's jobs only. Step 1: inventory everything from
Test job A (code, tests, docs, mockups, walkthrough, Test firm rows/files), show the
owner, wait for yes. Then swap tests, review routine, merge. After that: air samples
(plan + layout first, wait for yes).

## 2026-11-28 (Sat, 2:55 pm)
- Read the terminal's note on the final clearance job types (VA, MD); planning docs
  updated. Owner chose two separate types over one type that follows the State box.
- That merge skipped /code-review and /security-review (not available in that
  session): run both on it in the whole-codebase review before real data.
- Built from a cloud session, not the Mac: run `git pull` on the Mac first.
- Open with the pilot firm's IH: what a clearance job changes in the field (sample
  count, clearance letter, VA vs MD differences). Next session unchanged: air
  samples if answered, otherwise the firm dashboard.
- The pilot firm's IH can't sign in yet (sign-in email not arriving); being checked.

## 2026-11-28 (Sat, 1:10 pm)
- Read the terminal's setup summary; planning docs updated (setup marked done).
- Added to the safety gate before real data: a local copy of the database (Docker +
  Supabase CLI) so migrations and tests run there before the live database.
- Next session still depends on the pilot firm's IH: air samples if the sample
  questions are answered, otherwise the firm dashboard. The owner will say which.

## 2026-11-28 (Sat)
**Decided**
- Review routine is now a CLAUDE.md rule (commit 5c94857): define done, tests +
  screenshots, edge-case list, /code-review, /security-review, slow-4G speed check,
  then merge. Every feature, no skipping.
- Handoff: this file plus `from-terminal.md`; every Claude Code reply ends with a
  "For the chat" block the owner pastes back.
- Path to the first field test (a monitoring day, paper kept in parallel):
  air samples → photos → daily report + PCM data sheet as Word/PDF → firm dashboard →
  reviewer review and sign. Then the safety gate in `docs/launch/launch-checklist.md`
  plus a whole-codebase /code-review and /security-review and a speed check on every
  field screen.

**Next session**
- If the pilot firm's IH has answered the air-sample questions (which samples count
  toward the 2 during abatement, clearance count for bigger containments, excursion
  sample per worker or per day): plan air samples.
- If not: plan the firm dashboard (who is on site now, hours per tech this week from
  visit details, what needs attention). Reads existing data, no new tables.
- Either way: plan and screen layout first, wait for the owner's yes, then build.

**Waiting on the pilot firm** (meeting Sat Nov 28)
- Air-sample answers above; "gauges"; usual removal method and setup per material;
  Word/Excel versions of the daily log and PCM data sheet; 3-5 past asbestos jobs.
