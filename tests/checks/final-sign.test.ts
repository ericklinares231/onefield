import { describe, expect, it } from "vitest";
import { finalSignState, mayNeedSigning } from "@/lib/checks/final-sign";

describe("finalSignState", () => {
  it("signed as it is now: nothing to do", () => {
    expect(finalSignState("h1", "h1", [])).toBeNull();
  });
  it("never signed, nothing stopping it: sign it", () => {
    expect(finalSignState(null, "h1", [])).toEqual({ changed: false, problem: null });
  });
  it("changed since signed: sign again", () => {
    expect(finalSignState("h0", "h1", [])).toEqual({ changed: true, problem: null });
  });
  it("blocked: the first reason, without its full stop, and how many more", () => {
    expect(finalSignState(null, "h1", ["The daily log of Dec 12, 2026 isn't signed yet.", "A material row isn't confirmed."])).toEqual({
      changed: false,
      problem: "The daily log of Dec 12, 2026 isn't signed yet (+1 more)",
    });
  });
  it("signed, then changed and blocked: still says it changed", () => {
    expect(finalSignState("h0", "h1", ["One problem."])).toEqual({ changed: true, problem: "One problem" });
  });
});

describe("mayNeedSigning", () => {
  const t = "2026-12-20T10:00:00Z";
  it("never signed: check it", () => expect(mayNeedSigning({ jobComplete: true, updatedAt: t, latestSignedAt: null })).toBe(true));
  it("job not complete: check it (its daily logs may still change)", () =>
    expect(mayNeedSigning({ jobComplete: false, updatedAt: t, latestSignedAt: "2026-12-21T10:00:00Z" })).toBe(true));
  it("complete, saved after the signed copy: check it", () =>
    expect(mayNeedSigning({ jobComplete: true, updatedAt: "2026-12-22T10:00:00Z", latestSignedAt: "2026-12-21T10:00:00Z" })).toBe(true));
  it("complete, signed and untouched since: skipped", () =>
    expect(mayNeedSigning({ jobComplete: true, updatedAt: t, latestSignedAt: "2026-12-21T10:00:00Z" })).toBe(false));
});
