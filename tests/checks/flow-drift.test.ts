import { describe, expect, it } from "vitest";
import { checkFlowDrift } from "@/lib/checks/flow-drift";

const PILOT_FIRM_LIMIT = 0.05; // 5%

describe("checkFlowDrift", () => {
  it("flags 4.0 → 3.0 LPM (a 25% drop) instead of averaging it silently", () => {
    const result = checkFlowDrift(4, 3, PILOT_FIRM_LIMIT);
    expect(result.flagged).toBe(true);
    expect(result.change).toBeCloseTo(0.25);
  });
  it("passes unchanged flow", () => {
    expect(checkFlowDrift(5.5, 5.5, PILOT_FIRM_LIMIT).flagged).toBe(false);
  });
  it("passes a change of exactly 5% and flags anything over it", () => {
    expect(checkFlowDrift(10, 9.5, PILOT_FIRM_LIMIT).flagged).toBe(false);
    expect(checkFlowDrift(10, 9.4, PILOT_FIRM_LIMIT).flagged).toBe(true);
  });
  it("requires the firm's limit; there is no built-in default", () => {
    expect(() => checkFlowDrift(4, 3, Number.NaN)).toThrow(/limit/);
  });
});
