// A personal-sample worker as the tech types them: full name and the last 4
// digits of their SSN. A full SSN is never accepted (CLAUDE.md), and problem
// messages never repeat what was typed.

const MAX_NAME = 100;

/** Exactly 4 digits. Anything longer (a full SSN, dashes) is refused before it's sent. */
export function readLast4(typed: unknown): { ok: true; last4: string } | { ok: false; problem: string } {
  const t = typeof typed === "string" ? typed.trim() : "";
  if (!t) return { ok: false, problem: "Enter the last 4 digits of the worker's SSN." };
  const digits = t.replace(/\D/g, "");
  if (digits.length > 4) return { ok: false, problem: "Only the last 4 digits. Never enter a full Social Security number." };
  if (!/^\d{4}$/.test(t)) return { ok: false, problem: "Enter exactly 4 digits, e.g. 1234." };
  return { ok: true, last4: t };
}

/** The worker's full name as typed (letters, spaces, hyphens, apostrophes, periods). */
export function readWorkerName(typed: unknown): { ok: true; name: string } | { ok: false; problem: string } {
  // iPhones type curly apostrophes (’): read them as '.
  const t = typeof typed === "string" ? typed.trim().replace(/\s+/g, " ").replace(/[’‘]/g, "'") : "";
  if (!t) return { ok: false, problem: "Enter the worker's full name." };
  if ([...t].length > MAX_NAME) return { ok: false, problem: `Keep the name under ${MAX_NAME} characters.` };
  if (/\d/.test(t)) return { ok: false, problem: "A name has no numbers. Type the SSN digits in their own box." };
  if (!/^[\p{L}][\p{L}\p{M}' .-]*$/u.test(t)) return { ok: false, problem: "Use letters, spaces, hyphens and apostrophes only." };
  if (t.split(" ").filter((w) => /\p{L}/u.test(w)).length < 2) return { ok: false, problem: "Enter first and last name." };
  return { ok: true, name: t };
}

// Latin letters that don't lose their accent by decomposing.
const LETTERS: Record<string, string> = { ł: "l", đ: "d", ø: "o", æ: "ae", œ: "oe", ß: "ss", þ: "th", ð: "d", ı: "i" };

/** For matching the same worker: lower case, no accents, no punctuation, single spaces. */
export function normalizeWorkerName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[łđøæœßþðı]/g, (c) => LETTERS[c])
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’-]/g, "")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);

/** "Juan de la Cruz" → "JC"; "Ann-Marie O'Neil" → "AO"; "John Smith Jr." → "JS". First and last word, A-Z only. */
export function initialsOf(name: string): { ok: true; initials: string } | { ok: false; problem: string } {
  const all = normalizeWorkerName(name).split(" ").filter(Boolean);
  const words = all.length > 2 && SUFFIXES.has(all[all.length - 1]) ? all.slice(0, -1) : all;
  if (words.length < 2) return { ok: false, problem: "Enter first and last name in Latin letters." };
  return { ok: true, initials: (words[0][0] + words[words.length - 1][0]).toUpperCase() };
}

/** How a worker shows on field screens: initials and their number on the job. */
export function workerLabel(w: { initials: string; number: number }): string {
  return `${w.initials.split("").join(".")}. (worker ${w.number})`;
}

/** New workers one tech may add on one job in any 24 hours (the database enforces it: migration 20261129000019). */
export const NEW_WORKER_LIMIT = 10;

/** What the tech sees when the database refuses a new worker over the limit (code OF001). */
export function newWorkerLimitProblem(code: unknown): string | null {
  return code === "OF001"
    ? `You've added ${NEW_WORKER_LIMIT} new workers on this job in the last 24 hours, the most allowed. Pick the worker from the list, or ask your office.`
    : null;
}

/** The firm's deletion schedule as an admin chooses it: "keep", or 1 to 120 months after a job is complete. */
export function readDeleteAfter(choice: unknown, months: unknown): { ok: true; months: number | null } | { ok: false; problem: string } {
  if (choice === "keep") return { ok: true, months: null };
  if (choice !== "months") return { ok: false, problem: "Choose keep, or a number of months." };
  const t = typeof months === "string" ? months.trim() : "";
  if (!/^\d{1,3}$/.test(t) || Number(t) < 1 || Number(t) > 120) return { ok: false, problem: "Enter a whole number of months from 1 to 120." };
  return { ok: true, months: Number(t) };
}
