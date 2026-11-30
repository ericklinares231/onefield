// The crew on a pre-work inspection (IH, 2026-11-28): whether the crew is
// licensed, and how many workers, typed by the tech. Never defaulted.

export const MAX_WORKERS = 200;

/** The number of workers as typed: a whole number from 1 to 200. */
export function readWorkerCount(typed: unknown): { ok: true; workers: number } | { ok: false; problem: string } {
  const t = typeof typed === "string" ? typed.trim() : "";
  if (!t) return { ok: false, problem: "Enter the number of workers on the crew." };
  if (!/^\d{1,3}$/.test(t) || Number(t) < 1 || Number(t) > MAX_WORKERS) {
    return { ok: false, problem: `Enter the number of workers as a whole number from 1 to ${MAX_WORKERS}.` };
  }
  return { ok: true, workers: Number(t) };
}

/** How the crew reads on the summary and the report; null for inspections saved before crew was asked. */
export function crewText(crew: { licensed: boolean; workers: number } | null): string | null {
  if (!crew) return null;
  const who = `${crew.workers} ${crew.workers === 1 ? "worker" : "workers"}`;
  return crew.licensed ? `Crew of ${who}, licensed.` : `Crew of ${who}: not licensed.`;
}
