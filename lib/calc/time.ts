// Clock times and durations. Times are 24-hour "HH:MM" strings on the same day,
// exactly as the tech's taps record them.

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Minutes since midnight for a "HH:MM" time. Throws on anything else. */
export function clockToMinutes(time: string): number {
  const match = CLOCK.exec(time);
  if (!match) {
    throw new Error(`"${time}" is not a valid 24-hour time (expected HH:MM, e.g. 06:20)`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Whole minutes from start to stop on the same day.
 * Example: 11:10 to 12:36 is 86 minutes.
 * A stop before the start is an error, never a guess about crossing midnight.
 */
export function minutesBetween(start: string, stop: string): number {
  const minutes = clockToMinutes(stop) - clockToMinutes(start);
  if (minutes < 0) {
    throw new Error(`Stop time ${stop} is before start time ${start}`);
  }
  return minutes;
}
