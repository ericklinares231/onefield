// Morning setup comes back to the step the tech was on.
import { describe, expect, it } from "vitest";
import { currentStep, progressText, stepNumber } from "@/lib/checks/setup-steps";

const none = { briefing: false, scope: false, inspection: false };

describe("morning setup steps", () => {
  it("goes briefing → scope → inspection → done", () => {
    expect(currentStep(none, undefined)).toBe("briefing");
    expect(currentStep({ ...none, briefing: true }, undefined)).toBe("scope");
    expect(currentStep({ briefing: true, scope: true, inspection: false }, undefined)).toBe("inspection");
    expect(currentStep({ briefing: true, scope: true, inspection: true }, undefined)).toBe("done");
  });

  it("the briefing always comes first, whatever the address asks for", () => {
    expect(currentStep(none, "inspection")).toBe("briefing");
  });

  it("scope can be skipped (it's not required) and added later", () => {
    expect(currentStep({ ...none, briefing: true }, "inspection")).toBe("inspection");
    expect(currentStep({ briefing: true, scope: false, inspection: true }, undefined)).toBe("done");
    expect(currentStep({ briefing: true, scope: false, inspection: true }, "scope")).toBe("scope");
  });

  it("shows step x of 3", () => {
    expect([stepNumber("briefing"), stepNumber("scope"), stepNumber("inspection")]).toEqual([1, 2, 3]);
  });

  it("says what's done and what's left", () => {
    expect(progressText({ briefing: true, scope: false, inspection: false }, null)).toBe("Briefing ✓ · scope and inspection left");
    expect(progressText({ briefing: true, scope: true, inspection: true }, { authorized: true, at: "2026-10-03T13:30:00Z", byRecheck: false })).toBe(
      "Done · work authorized",
    );
    expect(progressText({ briefing: true, scope: false, inspection: true }, { authorized: false, stop: "other" })).toBe(
      "Done · work not authorized yet · scope not entered",
    );
    expect(progressText({ briefing: true, scope: true, inspection: true }, { authorized: false, stop: "fail" })).toBe(
      "Done · work stopped (pressure failing)",
    );
    expect(progressText({ briefing: true, scope: true, inspection: true }, { authorized: false, stop: "no-manometer" })).toBe(
      "Done · work stopped (no manometer)",
    );
  });
});

describe("every part of a work area's setup, tappable", () => {
  it("before the briefing: scope and inspection wait for it", async () => {
    const { setupLinks } = await import("@/lib/checks/setup-steps");
    const links = setupLinks({ briefing: false, scope: false, inspection: false }, null);
    expect(links.map((l) => [l.key, l.state])).toEqual([["briefing", "open"], ["scope", "locked"], ["inspection", "locked"]]);
  });
  it("after the briefing: the inspection can be opened before the scope", async () => {
    const { setupLinks } = await import("@/lib/checks/setup-steps");
    const links = setupLinks({ briefing: true, scope: false, inspection: false }, null);
    expect(links.find((l) => l.key === "inspection")).toMatchObject({ state: "open", step: "inspection" });
    expect(links.find((l) => l.key === "scope")).toMatchObject({ state: "open", step: "scope" });
  });
  it("work stopped: Fix and check again is offered", async () => {
    const { setupLinks } = await import("@/lib/checks/setup-steps");
    const links = setupLinks({ briefing: true, scope: true, inspection: true }, { authorized: false, stop: "fail" });
    expect(links.at(-1)).toMatchObject({ key: "recheck", step: "recheck", note: "Work is stopped" });
    expect(setupLinks({ briefing: true, scope: true, inspection: true }, { authorized: true, at: "", byRecheck: false })).toHaveLength(3);
  });
  it("a part still on the phone never says Saved", async () => {
    const { setupLinks } = await import("@/lib/checks/setup-steps");
    const all = { briefing: true, scope: true, inspection: true };
    const links = setupLinks(all, { authorized: true, at: "", byRecheck: false }, all);
    expect(links.every((l) => l.notSent && l.note.includes("not sent yet") && !/saved/i.test(l.note))).toBe(true);
    expect(setupLinks(all, null).some((l) => l.notSent)).toBe(false);
  });
});
