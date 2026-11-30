import { describe, expect, it } from "vitest";
import { pressureStop, pressureStopReason, type RecheckRecord, stoppedText, workStatus } from "@/lib/checks/work-status";

const at = "2026-10-03T13:30:00Z";
const recheck = (p: Partial<RecheckRecord>): RecheckRecord => ({
  id: "r1",
  at: "2026-10-03T14:10:00Z",
  savedAt: "2026-10-03T14:10:05Z",
  enteredLater: false,
  laterReason: null,
  cause: "Exhaust hose came off",
  fix: "Hose reattached",
  reading: -0.025,
  workAuthorized: true,
  ...p,
});

describe("the manometer stops work (IH, 2026-11-28)", () => {
  it("-0.020 or more negative passes; anything less negative stops work", () => {
    expect(pressureStop({ reading: -0.022 }, "full")).toBeNull();
    expect(pressureStop({ reading: -0.02 }, "full")).toBeNull();
    expect(pressureStop({ reading: -0.019 }, "full")).toBe("fail");
    expect(pressureStop({ reading: 0.01 }, "mini")).toBe("fail");
  });
  it("no manometer on site also stops work", () => {
    expect(pressureStop({ noManometer: true }, "full")).toBe("no-manometer");
  });
  it("without containment no reading is asked, so nothing stops", () => {
    expect(pressureStop({ noManometer: true }, "none")).toBeNull();
  });
  it("the saved reason says what was read, worked out", () => {
    expect(pressureStopReason({ reading: -0.012 })).toBe("Work stopped: manometer -0.012 in. w.c. does not meet -0.020 in. w.c.");
    expect(pressureStopReason({ noManometer: true })).toContain("no manometer on site");
    expect(() => pressureStopReason({ reading: -0.03 })).toThrow();
  });
});

describe("where work stands after re-checks", () => {
  const stopped = { at, manometer: { reading: -0.012 }, workAuthorized: false };
  it("authorized at the inspection", () => {
    expect(workStatus({ ...stopped, manometer: { reading: -0.022 }, workAuthorized: true }, [], "full")).toEqual({ authorized: true, at, byRecheck: false });
  });
  it("stopped by a failing reading until a re-check passes", () => {
    expect(workStatus(stopped, [], "full")).toEqual({ authorized: false, stop: "fail" });
    expect(workStatus(stopped, [recheck({ reading: -0.015, workAuthorized: false })], "full")).toEqual({ authorized: false, stop: "fail" });
    expect(workStatus(stopped, [recheck({ reading: -0.015, workAuthorized: false }), recheck({ id: "r2" })], "full")).toEqual({
      authorized: true,
      at: "2026-10-03T14:10:00Z",
      byRecheck: true,
    });
  });
  it("no manometer at the inspection, then a passing re-check that wasn't authorized yet", () => {
    expect(workStatus({ ...stopped, manometer: { noManometer: true } }, [], "full")).toEqual({ authorized: false, stop: "no-manometer" });
    expect(workStatus({ ...stopped, manometer: { noManometer: true } }, [recheck({ workAuthorized: false })], "full")).toEqual({
      authorized: false,
      stop: "other",
    });
  });
  it("not authorized yet for another reason (no containment)", () => {
    expect(workStatus({ at, manometer: { noManometer: true }, workAuthorized: false }, [], "none")).toEqual({ authorized: false, stop: "other" });
    expect(workStatus({ at, manometer: { noManometer: true }, workAuthorized: false }, [recheck({ reading: null })], "none").authorized).toBe(true);
  });
  it("plain words for the visit screen", () => {
    expect(stoppedText("Basement bedroom", { authorized: false, stop: "fail" })).toBe("Basement bedroom: work stopped. Containment pressure is failing.");
    expect(stoppedText("Roof", { authorized: false, stop: "other" })).toBe("Roof: work not authorized yet.");
  });
});
