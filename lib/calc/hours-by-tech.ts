// Hours per tech per week for the firm dashboard. Hours come only from saved
// visit details (to − from − lunch, lib/calc/hours.ts); a visit without
// details is counted as "without details", never estimated.
import { totalHoursOnSite } from "./hours";

export type VisitForHours = {
  techId: string;
  techName: string;
  /** When the tech checked in (ISO time). */
  checkedInAt: string;
  checkedOutAt: string | null;
  /** The newest saved visit details, or null if none yet. */
  details: { reportDate: string; from: string; to: string; lunch: number } | null;
};

export type WeekTotal = { hours: number; withoutDetails: number };
export type TechHours = { techId: string; techName: string; weeks: Record<string, WeekTotal> };

/** The Monday (YYYY-MM-DD) of the week a date (YYYY-MM-DD) falls in. Weeks run Monday to Sunday. */
export function weekOf(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Not a date: "${date}"`);
  const d = new Date(`${date}T00:00:00Z`);
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - daysSinceMonday);
  return d.toISOString().slice(0, 10);
}

/** The Monday one week before. */
export function weekBefore(monday: string): string {
  const d = new Date(`${monday}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
}

/**
 * Adds up each tech's hours in the given weeks (Mondays). A visit with details
 * counts in the week of its report date; a checked-out visit without details
 * counts as "without details" in the week it was checked in. Open visits
 * (still on site) aren't counted yet.
 */
export function hoursByTech(visits: VisitForHours[], weeks: string[]): TechHours[] {
  const techs = new Map<string, TechHours>();
  for (const v of visits) {
    const week = v.details ? weekOf(v.details.reportDate) : v.checkedOutAt ? weekOf(v.checkedInAt.slice(0, 10)) : null;
    if (!week || !weeks.includes(week)) continue;
    const tech = techs.get(v.techId) ?? { techId: v.techId, techName: v.techName, weeks: {} };
    const total = tech.weeks[week] ?? { hours: 0, withoutDetails: 0 };
    if (v.details) total.hours += totalHoursOnSite(v.details.from, v.details.to, v.details.lunch);
    else total.withoutDetails += 1;
    tech.weeks[week] = total;
    techs.set(v.techId, tech);
  }
  return [...techs.values()].sort((a, b) => a.techName.localeCompare(b.techName));
}

/** "32.5 h", "8 h", "8.25 h": shown as worked out, never rounded into a different number. */
export function hoursText(hours: number): string {
  return `${Number(hours.toFixed(2))} h`;
}
