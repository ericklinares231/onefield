// A person's full name as it prints on the daily log and under a signature.

/** The name to save (spaces tidied), or what's wrong with it, in plain words. */
export function checkPersonName(raw: string): { ok: true; name: string } | { ok: false; problem: string } {
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length === 0) return { ok: false, problem: "Type your full name." };
  if (name.length < 2) return { ok: false, problem: "Type your full name (first and last)." };
  if (name.length > 120) return { ok: false, problem: "That's too long. Use at most 120 characters." };
  if (!/\p{L}/u.test(name)) return { ok: false, problem: "A name needs letters." };
  if (/[<>{}\\|@#$%^*=_~`]/.test(name)) return { ok: false, problem: "Use letters, spaces, hyphens, apostrophes and periods only." };
  return { ok: true, name };
}

/** Where to go after saving: only a path inside the app (never another site). */
export function safeNext(next: unknown): string {
  return typeof next === "string" && /^\/(?![/\\])[\w\-./?=&%]*$/.test(next) ? next : "/";
}
