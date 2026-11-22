import { minutesBetween } from "./time";

/**
 * Total hours on site for the daily report header: (to − from − lunch) / 60.
 * Example: 06:00 to 14:30 with a 30-minute lunch is 8.0 hours.
 * Lunch must be entered (0 is allowed only when the tech confirms no lunch).
 */
export function totalHoursOnSite(from: string, to: string, lunchMinutes: number): number {
  if (!Number.isInteger(lunchMinutes) || lunchMinutes < 0) {
    throw new Error(`Lunch must be a whole number of minutes, 0 or more (got ${lunchMinutes})`);
  }
  const onSite = minutesBetween(from, to);
  if (lunchMinutes >= onSite) {
    throw new Error(`Lunch (${lunchMinutes} min) is not shorter than time on site (${onSite} min)`);
  }
  return (onSite - lunchMinutes) / 60;
}
