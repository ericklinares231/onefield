/**
 * Cleans up a typed email address (trims spaces, lower-cases it) and checks it
 * looks like an address. Returns null when it doesn't, so the screen can show
 * a message instead of guessing.
 */
export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
