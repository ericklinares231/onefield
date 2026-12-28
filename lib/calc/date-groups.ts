// The desktop sidebar's job groups by latest activity, in the reader's own time
// zone (it runs in the browser): Today, Yesterday, This week (the 7 days before
// today), This month (the 30 days before today), Older; complete and cancelled
// jobs go under Closed whatever their date. Newest first within a group.

export const GROUPS = ["Today", "Yesterday", "This week", "This month", "Older", "Closed"] as const;
export type Group = (typeof GROUPS)[number];

const DAY = 86_400_000;
/** Midnight at the start of `d`'s day, local time. */
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Which group a time of last activity falls in, seen from `now`. */
export function activityGroup(lastActivity: string, now: Date): Exclude<Group, "Closed"> {
  const t = Date.parse(lastActivity);
  if (!Number.isFinite(t)) throw new Error(`Not a time: ${lastActivity}`);
  const today = startOfDay(now);
  if (t >= today) return "Today"; // a time later today (clock skew) is still today
  // Whole days back, by calendar day (a daylight-saving day isn't 24 hours).
  const daysBack = Math.round((today - startOfDay(new Date(t))) / DAY);
  if (daysBack === 1) return "Yesterday";
  if (daysBack <= 7) return "This week";
  if (daysBack <= 30) return "This month";
  return "Older";
}

/** The jobs in display order: each non-empty group with its jobs, newest first. */
export function groupJobs<T extends { lastActivity: string; closed: boolean }>(jobs: T[], now: Date): { group: Group; jobs: T[] }[] {
  const by = new Map<Group, T[]>();
  for (const j of jobs) {
    const g: Group = j.closed ? "Closed" : activityGroup(j.lastActivity, now);
    by.set(g, [...(by.get(g) ?? []), j]);
  }
  return GROUPS.filter((g) => by.has(g)).map((g) => ({
    group: g,
    jobs: by.get(g)!.sort((a, b) => Date.parse(b.lastActivity) - Date.parse(a.lastActivity)),
  }));
}
