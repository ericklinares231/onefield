# The owner's steps before real data

Click-by-click; nothing here needs Claude Code. Never paste a key or password into
the chat. Tick each one in `launch-checklist.md` when it's done.

## 1. Supabase Pro and daily backups (about 10 minutes)
1. supabase.com → sign in → the OneField project → **Organization settings → Billing**.
2. Change the plan to **Pro** (daily backups kept 7 days).
   Then Authentication → Sign In / Providers → Email → turn on **Prevent use of
   leaked passwords** → Save (Pro only; minimum length 10 is already set).
3. **Database → Backups**: check a backup with today's or yesterday's date is listed.

## 2. Restore test (about 30 minutes, once)
1. In **Database → Backups**, pick the newest backup → **Restore to a new project**
   (never restore over the live project).
2. When the new project is ready, open its **Table editor** and check `jobs` and
   `visits` have rows. Then delete that new project.
3. Tell Claude Code "restore test done" with the date.

## 3. Vercel rollback drill (about 15 minutes)
1. vercel.com/onefield1/onefield/deployments.
2. On the second row (the previous Production deployment) → **⋯ → Promote** (or
   **Instant Rollback**). Open app.onefields.app: it still works.
3. On the newest row → **⋯ → Promote** to go forward again. Check the app again.

## 4. Error alerts (Sentry, about 10 minutes)
1. sentry.io → sign up (free) → create a project, platform **Next.js**, name it
   `onefield`.
2. Copy the **DSN** it shows (starts with `https://` and ends in a number).
3. vercel.com/onefield1/onefield/settings/environment-variables → Key
   `NEXT_PUBLIC_SENTRY_DSN`, Value: the DSN, Production → Save → redeploy.
4. Tell Claude Code "sentry in vercel"; it sends a test error to check it arrives.
