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

