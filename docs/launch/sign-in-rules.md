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
