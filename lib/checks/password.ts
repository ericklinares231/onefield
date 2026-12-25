// A new password, checked before it goes to Supabase (which checks again, and
// refuses passwords found in known leaks once that setting is on).

export const PASSWORD_MIN = 10;
/** Supabase stores passwords with bcrypt, which uses only the first 72 bytes. */
export const PASSWORD_MAX_BYTES = 72;

/** What's wrong with the new password, in plain words, or null when it's fine. */
export function passwordProblem(password: string, again: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return "That's too long. Use at most 72 letters, numbers or symbols.";
  if (password.trim() !== password) return "Remove the spaces at the start or end.";
  if (password !== again) return "The two passwords don't match. Type it the same both times.";
  return null;
}
