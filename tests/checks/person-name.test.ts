import { describe, expect, it } from "vitest";
import { checkPersonName, safeNext } from "@/lib/checks/person-name";

describe("checkPersonName", () => {
  it("tidies spaces and keeps the name as typed", () => {
    expect(checkPersonName("  Ann-Marie   O'Neil Jr. ")).toEqual({ ok: true, name: "Ann-Marie O'Neil Jr." });
  });
  it("accepts accented letters", () => {
    expect(checkPersonName("José Peña")).toEqual({ ok: true, name: "José Peña" });
  });
  it("refuses blank, one letter, no letters, or code-like characters", () => {
    expect(checkPersonName("   ").ok).toBe(false);
    expect(checkPersonName("A").ok).toBe(false);
    expect(checkPersonName("1234").ok).toBe(false);
    expect(checkPersonName("<b>Test</b>").ok).toBe(false);
  });
  it("refuses more than 120 characters", () => {
    expect(checkPersonName("a".repeat(121)).ok).toBe(false);
  });
});

describe("safeNext", () => {
  it("keeps a path inside the app", () => {
    expect(safeNext("/firms/f1/jobs/j1/visit")).toBe("/firms/f1/jobs/j1/visit");
  });
  it("never sends to another site", () => {
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext(undefined)).toBe("/");
  });
});
