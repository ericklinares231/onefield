# The OneField website (onefields.app)

A plain website (HTML, CSS and a little JavaScript), separate from the app. The app
stays at app.onefields.app; the website's "Log in" buttons go there. Nothing here
touches the app or its database.

- `index.html`: the page. Every claim is something the app does today: no invented
  customers, numbers or quotes. The pilot firm is never named.
- `styles.css`, `site.js`: the look, and the moving parts (tabs, fade-ins, the
  "Try the math" calculator, which uses the app's own formulas).
- `brand/`: logos (the `-sway` ones move), the icon and `share.png` (the picture shown
  when the link is shared).
- `videos/`: the two walk-throughs, recorded in the app with the Test firm only.
- `robots.txt`, `sitemap.xml`: tell Google what to read. `vercel.json`: settings.

## Putting it live (owner's yes first)

1. In Vercel: a new project from this repository with **Root Directory** set to
   `website` (no build command; Framework: Other).
2. Move the domain: `onefields.app` (and `www.onefields.app`) come off the app's
   project, where they now only forward to the app, and go on the website project.
   `app.onefields.app` stays on the app's project.
3. Open https://onefields.app and check: the page, Log in, the videos, the
   calculator, and https://onefields.app/robots.txt and /sitemap.xml.

## Getting found on Google (owner, once the site is live)

Needs the owner's Google account, so it's done by the owner.

1. Go to https://search.google.com/search-console and choose **Add property →
   Domain**, type `onefields.app`.
2. Google shows a TXT record. Add it in Vercel → the team's **Domains** →
   onefields.app → DNS records (type TXT, name `@`). Back in Search Console, tap
   **Verify** (it can take a few minutes).
3. In Search Console: **Sitemaps** → enter `sitemap.xml` → Submit.
4. **URL inspection** → `https://onefields.app/` → **Request indexing**.
5. Google usually lists a new site within a few days to two weeks. Search
   `site:onefields.app` to check.

Also worth doing (free): a Google Business Profile, and a LinkedIn company page that
links to https://onefields.app. Links from other sites help Google find and trust it.
