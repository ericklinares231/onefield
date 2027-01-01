# Threat map: every way in, how risky, tested yet?

Update the "Tested?" column whenever a test is added. Before a second firm, a
professional penetration test covers every row.

| Way in | What could go wrong | Risk | Tested? |
|---|---|---|---|
| Sign-in links | Link forwarded or reused; someone signs in as another person | High | Partly (one-time links). To test: old link, link on another device, link after sign-out |
| Password sign-in (enabled in Supabase, not offered in the app) | Someone sets or guesses a password through Supabase's API | Medium | No. Include in the security review |
| Lost or shared phone (no automatic sign-out) | Someone else opens the app on a tech's phone | Medium | To test: removing the person cuts access at once |
| Invitations | Someone claims an invitation meant for another email | High | Yes (`tests/db/invitations.sql`) |
| Database API (the publishable key is public by design) | Reading another firm's data directly | High | Yes (`tests/db/firm_isolation.sql`; `tests/db/every_table_isolation.sql` and `every_function_isolation.sql`: every table, function and file folder) |
| Typed addresses and copied button requests | Opening another firm's page or download by its address; sending another firm's button request with your own sign-in | High | Yes (`tests/e2e/other-firm.spec.mjs`) |
| Document upload (PDF) | Huge file, fake PDF, harmful content, filling storage | High | Partly (60 s per page). To test: 100 MB file, renamed .exe, 300-page scan |
| Photo upload (not built) | HEIC won't open, very large photos, location data leaking | Medium | Not built. Must convert HEIC, cap size, strip location |
| Admin pages (team, delete job) | A tech reaching admin actions | High | Partly (role checks). To test: every admin action as a tech |
| Field saves | Double-tap saves twice; edits to add-only records | Medium | Designed for. To test with Playwright |
| AI report drafting (not built) | Text in notes or a PDF tricking the AI | Medium | Rule: notes are data, never instructions. To test with a planted instruction |
| Email sending | Someone spamming sign-in links | Low | Supabase limits (30 per hour, 1 per address per minute) |
| Reports sent to clients (not built) | A report link guessed or forwarded | Medium | Plan: signed links that expire |
