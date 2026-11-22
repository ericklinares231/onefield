import { averageFlow } from "@/lib/calc/volume";

export type FlowDriftResult = {
  /** Change from pre to post flow as a fraction of the pre flow (0.25 = 25%). */
  change: number;
  /** True when the change is over the firm's limit; the reviewer must look. */
  flagged: boolean;
};

/**
 * Compares pre- and post-sample flow. A change over the firm's limit (the
 * pilot firm uses 5%) is flagged for the reviewer, never silently averaged away.
 * Example: 4.0 → 3.0 LPM is a 25% change and is flagged at a 5% limit.
 * The limit is a firm setting, so it must always be passed in.
 */
export function checkFlowDrift(preLpm: number, postLpm: number, limit: number): FlowDriftResult {
  averageFlow(preLpm, postLpm); // validates both flows
  if (!Number.isFinite(limit) || limit <= 0 || limit >= 1) {
    throw new Error(`Flow change limit must be a fraction between 0 and 1 (got ${limit})`);
  }
  const change = Math.abs(postLpm - preLpm) / preLpm;
  return { change, flagged: change > limit };
}
