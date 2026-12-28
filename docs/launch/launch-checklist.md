# Launch checklist: before the pilot firm enters real data

Tick each line in a commit when it's done.

## Safety net 1: database changes
- [x] Every database change is a numbered migration file in `supabase/migrations/`.
- [x] Rule in CLAUDE.md: never change tables by hand in the Supabase dashboard.
- [ ] Risky migrations tried on a copy first (needs sign-in on preview links).

## Safety net 2: backups
- [ ] Supabase Pro: daily backups, last 7 days kept.
- [ ] Test a restore once: restore a backup into a spare project and check that a job,
      its visits and its files open. A backup that was never restored is only a hope.
- [ ] A separate backup of stored files (documents, photos): database backups don't
      include them. Proposed: a weekly copy of the storage bucket.
- [ ] A monthly full export kept outside Supabase (records are never auto-deleted).

## Safety net 3: rollbacks
- [ ] Rollback drill on Vercel: push a harmless change, then use Instant Rollback on
      the Production Deployment tile.
- On the Hobby plan only the previous deploy can be restored. After a rollback, new
  pushes stop going live until a deploy is promoted again, so a rollback is always
  followed by a fix and a promote.
- A bad migration is not undone by a Vercel rollback; it's fixed by a new migration
  or a restore.

## Sign-in and data
- [x] Sign-in rules decided (`sign-in-rules.md`).
- [x] Removing a tech cuts access, also to their own past records and on a phone that's still signed in (migration 20261214000030; tests/db/removed_member.sql; checked on the live database 2026-12-25).
- [ ] Firm export built and tested (`data-rules.md`).

## Testing
- [ ] `edge-case-tests.md` passes, including the Playwright cases.
- [ ] Independent security review by a separate agent that didn't write the code,
      including password sign-in.
- [ ] Error alerts switched on: Sentry built (nothing about people or firms is sent); the owner adds NEXT_PUBLIC_SENTRY_DSN (`owner-steps.md` step 4).

## Re-run to prove each fix
Every fix found by this checklist is proven by running its check again (the test, the
SQL test, the browser run) and writing the result next to it. A fix isn't done until
that re-run passes.

## Still shaky (known, not yet fixed)
- Offline mode: saves need signal; a failed save waits with "Not saved, tap to retry".
  Measured by the failed-save log; decided after 15-20 real visits.
- The Playwright suite (`npm run e2e`, 2026-12-27) covers the whole dry-run day, two
  tabs, a double tap, lost signal and sign-in links. Not covered yet: two techs saving at
  once, removed-tech access on a signed-in phone, HEIC photos, and sending a signed PDF
  (the share sheet is the owner's real-iPhone check).
- The final report reads clearance and blank rows by the codes FC and FB (the pilot
  firm's); other firms' codes come later.
- Real-iPhone checks (camera, share sheet, Larger Text, keyboard) are the owner's.

