// Air sample flow and volume. Flow rates are litres per minute (LPM).

function assertFlow(name: string, lpm: number): void {
  if (!Number.isFinite(lpm) || lpm <= 0) {
    throw new Error(`${name} flow must be a positive number of LPM (got ${lpm})`);
  }
}

/** Average of the pre- and post-sample flow. Example: 4.0 and 3.0 give 3.5. */
export function averageFlow(preLpm: number, postLpm: number): number {
  assertFlow("Pre-sample", preLpm);
  assertFlow("Post-sample", postLpm);
  return (preLpm + postLpm) / 2;
}

/**
 * Litres of air drawn: minutes × average flow.
 * Example: 86 minutes at 15.0 LPM is 1,290 L.
 * Rounding for display happens on the report, not here.
 */
export function sampleVolumeLitres(minutes: number, averageLpm: number): number {
  if (!Number.isInteger(minutes) || minutes <= 0) {
    throw new Error(`Sampling time must be a positive whole number of minutes (got ${minutes})`);
  }
  assertFlow("Average", averageLpm);
  return minutes * averageLpm;
}
