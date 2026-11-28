// Reads the settings the app needs from environment variables.
// No fallbacks: if a setting is missing, stop with a clear message instead of
// guessing a value (see CLAUDE.md, Core rules).

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Add it in Vercel (Project → Settings → Environment Variables) or in .env.local for local development.`,
    );
  }
  return value;
}

// Both values are safe to show in the browser: the publishable key only allows
// what row-level security permits.
export function supabaseUrl(): string {
  return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function supabasePublishableKey(): string {
  return required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

type Env = Record<string, string | undefined>;

// Where sign-in links open. Both are read from this copy's own settings, never
// from the incoming request, and checked against Supabase's Redirect URLs
// allow list, which holds only exact addresses we own (no wildcards: a
// wildcard like *-team.vercel.app also matches other people's sites, which
// could then receive a real sign-in token). Server-only. No fallback: a
// missing or malformed address stops with a clear message.

/**
 * This copy's address, for links requested on its login page: the live app
 * (APP_URL on Vercel, Production and Preview: https://app.onefields.app) or
 * the owner's Mac (.env.local: http://localhost:3000). Previews get live
 * links on purpose (see docs/launch/sign-in-rules.md).
 */
export function appUrl(env: Env = process.env): string {
  return bareOrigin("APP_URL", required("APP_URL", env.APP_URL));
}

/** The live app's address, for invitations: the person invited isn't on the admin's computer. */
export function liveAppUrl(env: Env = process.env): string {
  return bareOrigin("LIVE_APP_URL", required("LIVE_APP_URL", env.LIVE_APP_URL));
}

/** Accepts only a plain address like https://app.example.com (a trailing / is fine). */
function bareOrigin(name: string, value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} is not a web address: "${value}". Use the form https://app.example.com.`);
  }
  const plain =
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.pathname === "/" &&
    !url.search &&
    !url.hash &&
    !url.username &&
    !url.password;
  if (!plain) {
    throw new Error(`${name} must be just the address, like https://app.example.com, with no path: "${value}".`);
  }
  return url.origin;
}
