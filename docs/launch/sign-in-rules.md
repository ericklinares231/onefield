# Sign-in rules

Decided by the owner 2026-11-26.

- Who signs in: admins, reviewers and field techs, each only after an invitation
  from a firm admin.
- Two ways in (owner, 2026-12-25): an email sign-in link, or email and password.
  Passwords are stored and checked by Supabase Auth only, never by the app.
  Invitations still arrive as a sign-in link (that's how a new person proves the
  email is theirs).
- After a link sign-in, someone with no password yet is offered "Create a password"
  (at least 10 characters, typed twice). "Not now" is allowed; the offer comes back
  at the next link sign-in. Everyone (techs too). A forgotten password: sign in with a
  link, then "Password" on the home screen to set a new one.
- Supabase settings (Authentication → Sign In / Providers → Email): minimum password
  length 10. Leaked password protection (checks HaveIBeenPwned) needs Supabase Pro:
  turn it on with the Pro upgrade (owner-steps.md). The owner sets these in the
  dashboard; they can't go in a migration.
- Rate limit on sign-in: Supabase's own limits (owner, 2026-12-25).
- No automatic sign-out for now. A session lasts until the person signs out, on any
  number of devices (Supabase's default). Time limits would need Supabase Pro if
  wanted later.
- Remote sign-out: an admin removes the person from the firm. Their access to the
  firm's data stops at once, even if the phone is still signed in.
- Lost phone: the admin removes the person, then adds them back once they sign in on
  the new phone.
- Unsaved answers kept on the phone are cleared on sign-out.
- Later idea: a "Sign out all my devices" button.

## Where a sign-in link opens (2026-11-28)

- A link requested on the login page opens on the copy of the app it was
  requested from: the live app, or the owner's Mac. Vercel previews get live
  links (see the security note below).
- An invitation link always opens on the live app (the person invited isn't on
  the admin's computer).
- The addresses come from each copy's own settings (`lib/env.ts`), never from the
  incoming request, and are always passed to Supabase explicitly:
  - `APP_URL`: Vercel Production and Preview `https://app.onefields.app`;
    `.env.local` `http://localhost:3000`.
  - `LIVE_APP_URL`: `https://app.onefields.app` everywhere.
  - Missing or malformed → "could not be sent" (logged), never a default.
- Supabase only sends a link to the Site URL (`https://app.onefields.app`) or an
  address on its allow list (Authentication → URL Configuration → Redirect URLs).
  The list holds exactly `http://localhost:3000/**` and `http://localhost:3000`
  (the app asks for the address with no slash at the end).

**Security note: never put a wildcard in the host part of a Redirect URL.**
The email template uses `{{ .RedirectTo }}`, and anyone can ask Supabase for a
sign-in email with any redirect address on the list (the publishable key is
public). A pattern like `https://*-onefield1.vercel.app/**` also matches other
people's Vercel projects (e.g. `evil-onefield1.vercel.app`), so an attacker could
send a user a genuine OneField email whose link delivers the sign-in token to
their site. Found by /security-review, 2026-11-28. If previews ever need their
own links, add one exact address at a time, or use a preview subdomain of a
domain we own.

### Email templates (Supabase → Authentication → Emails)

Email templates can't go in a migration file, so the link line is recorded here.
In both **Magic Link** and **Confirm signup**, the link is:

```html
<a href="{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Sign in to OneField</a>
```

`{{ .RedirectTo }}` is the address the app asked for, once Supabase has checked it
against the Site URL and the allow list.
