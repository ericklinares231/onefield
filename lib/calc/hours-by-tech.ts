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

/** The local date (YYYY-MM-DD) of a moment, for a clock `offsetMinutes` behind UTC (as the browser's getTimezoneOffset gives it). */
export function localDate(iso: string, offsetMinutes: number): string {
  return new Date(new Date(iso).getTime() - offsetMinutes * 60_000).toISOString().slice(0, 10);
}

/**
 * Adds up each tech's hours in the given weeks (Mondays). Only finished visits
 * count: a visit still open (tech on site) isn't added yet, even if its details
 * were saved early. A visit with details counts in the week of its report date
 * (the phone's local date); one without details counts as "without details" in
 * the week of its check-in, as a local date for the viewer's clock
 * (`viewerOffsetMinutes`, from the browser).
 */
export function hoursByTech(visits: VisitForHours[], weeks: string[], viewerOffsetMinutes: number): TechHours[] {
  const techs = new Map<string, TechHours>();
  for (const v of visits) {
    if (!v.checkedOutAt) continue;
    const week = weekOf(v.details ? v.details.reportDate : localDate(v.checkedInAt, viewerOffsetMinutes));
    if (!weeks.includes(week)) continue;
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
