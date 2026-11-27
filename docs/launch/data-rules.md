# Data rules: what OneField keeps, for how long, and who sees it

Decided by the owner 2026-11-26. Change only with a new line in `docs/decisions.md`.

## What OneField keeps
- Firms: name, seat count, settings.
- People: email, name, role (admin, reviewer, field tech).
- Jobs: address, client, job number, state, notification dates and permit numbers,
  material list, uploaded documents (inspection reports, work plans).
- Visits: check-in and check-out (tapped time and server time), visit log, briefings,
  inspections, scope, samples, photos, notes.
- Save log: times and ids of save attempts only.
- On the tech's phone only: the unsaved answers of a field form, so an interrupted tech
  comes back to them (decided 2026-11-26). Deleted when the server confirms the save,
  at check-out and at sign-out; ignored after a day. Never sent anywhere until saved.

## What OneField never keeps
- GPS or any location. Photo location data is stripped on upload.
- Card numbers. Stripe holds them when billing is added.
- Full Social Security numbers. At most the last 4 digits, on personal-sample worker
  records only (encrypted table, reviewer and admin only; see CLAUDE.md, Security).
  OSHA requires SSNs in the employer's asbestos exposure monitoring records; whether
  last 4 is enough, and who holds the rest, is an open question for the pilot firm.

## How long we keep it
- OSHA requires asbestos exposure records to be kept at least 30 years (29 CFR
  1926.1101, Appendix H). The duty sits with the employer, but firms will rely on
  OneField to hold their monitoring records.
- OneField never deletes job, visit, sample or report records on a timer. Nothing is
  automatic. (The worker-data table in CLAUDE.md is deleted only on a schedule the firm
  sets itself; there is no default.)
- When a firm leaves, it gets a full export: every report as PDF and Word, data
  sheets, photos, and the raw data as spreadsheets. OneField keeps a read-only copy
  for 90 days, then deletes it only if the firm asks in writing. Open: a paid
  long-term archive instead.
- Already enforced: a job with any visit can't be deleted.

## Who sees what (enforced by row-level security on every table)
- A firm sees only its own data; two firms never mix, even on the same phone.
- Field techs see only jobs assigned to them.
- Reviewers and admins see all of their firm's jobs. Only admins invite, change
  roles and delete jobs.
- Removing someone from a firm cuts their access to that firm's data at once,
  because every rule checks current membership.

## Where it lives
- Supabase, US East. HTTPS in transit; encrypted at rest by Supabase.
- Files in a private storage bucket, one folder per firm, opened only through
  short-lived signed links.
- US customers only for now (MD, VA, DC). Revisit privacy laws before a firm outside
  the US signs up.

## Backups
- Free plan (today): Supabase takes no daily backups. Test data only.
- Database backups don't include stored files; documents and photos need their own
  backup. See `launch-checklist.md`.
