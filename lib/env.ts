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

/**
 * The web address of this copy of the app (live, a Vercel preview, or the
 * owner's Mac), so a sign-in link opens on the copy it was requested from.
 * Server-only. Read from this copy's own settings, never from the incoming
 * request, so a forged request can't steer a link elsewhere. Supabase also
 * refuses any address that isn't on its Redirect URLs allow list.
 *
 * - Vercel preview: the branch's preview address, which Vercel sets itself.
 * - Everywhere else: APP_URL (Vercel production setting, or .env.local).
 * No fallback: a missing or malformed address stops with a clear message.
 */
export function appUrl(env: Env = process.env): string {
  if (env.VERCEL_ENV === "preview") {
    const host = required("VERCEL_BRANCH_URL", env.VERCEL_BRANCH_URL);
    return bareOrigin("VERCEL_BRANCH_URL", `https://${host}`);
  }
  return bareOrigin("APP_URL", required("APP_URL", env.APP_URL));
}

/** Accepts only a plain address like https://app.example.com (a trailing / is fine). */
function bareOrigin(name: string, value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} is not a web address: "${value}". Use the form https://app.example.com.`);
  }
  const plain = (url.protocol === "https:" || url.protocol === "http:") && url.pathname === "/" && !url.search && !url.hash && !url.username;
  if (!plain) {
    throw new Error(`${name} must be just the address, like https://app.example.com, with no path: "${value}".`);
  }
  return url.origin;
}
