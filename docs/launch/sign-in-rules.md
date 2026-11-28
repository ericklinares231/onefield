# Sign-in rules

Decided by the owner 2026-11-26.

- Who signs in: admins, reviewers and field techs, each only after an invitation
  from a firm admin.
- The app offers email sign-in links only. Password sign-in stays enabled in the
  Supabase settings (not switched off); the security review checks it.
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
  requested from: the live app, a Vercel preview, or the owner's Mac.
- An invitation link always opens on the live app (the person invited isn't on
  the admin's computer).
- The address comes from each copy's own settings (`lib/env.ts`, `appUrl`), never
  from the incoming request: `APP_URL` on Vercel Production
  (`https://app.onefields.app`) and in `.env.local` (`http://localhost:3000`);
  previews use the branch address Vercel sets itself. Missing → "could not be
  sent", never a default.
- Supabase only sends a link to an address on its allow list
  (Authentication → URL Configuration → Redirect URLs). Anything else falls back to
  the Site URL (live). The list holds exactly: `http://localhost:3000/**` and
  `https://*-onefield1.vercel.app/**` (this team's previews only). The live
  site is the Site URL.

### Email templates (Supabase → Authentication → Emails)

Email templates can't go in a migration file, so the link line is recorded here.
In both **Magic Link** and **Confirm signup**, the link is:

```html
<a href="{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Sign in to OneField</a>
```

`{{ .RedirectTo }}` is the address the app asked for (checked against the allow
list), or the Site URL when it asked for none (invitations).
