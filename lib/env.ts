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
