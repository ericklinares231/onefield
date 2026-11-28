# From the planning chat → Claude Code

The owner plans in a claude.ai chat and builds here. The chat writes decisions and
the next feature brief in this file (newest entry on top); the owner also pastes them
in. Read the newest entry at the start of every session. Same no-real-names rule as
the rest of the repo: roles and test-job labels only.

---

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
