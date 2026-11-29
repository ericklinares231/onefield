import { describe, expect, it } from "vitest";
import { readFibers, readFields } from "@/lib/checks/counts";

describe("fibers counted", () => {
  it("reads whole and half fibers, and 0", () => {
    expect(readFibers("8.5")).toEqual({ ok: true, fibers: 8.5 });
    expect(readFibers(" 4 ")).toEqual({ ok: true, fibers: 4 });
    expect(readFibers("0")).toEqual({ ok: true, fibers: 0 });
  });
  it("blank is not 0; odd input is refused with plain words", () => {
    expect(readFibers("").ok).toBe(false);
    expect(readFibers("8,5")).toEqual({ ok: false, problem: "Use a dot for decimals (8.5)." });
    expect(readFibers("8.3").ok).toBe(false);
    expect(readFibers("-1").ok).toBe(false);
    expect(readFibers("eight").ok).toBe(false);
    expect(readFibers("8.55").ok).toBe(false);
  });
});

describe("fields counted", () => {
  it("reads a whole number", () => {
    expect(readFields("100")).toEqual({ ok: true, fields: 100 });
    expect(readFields("40")).toEqual({ ok: true, fields: 40 });
  });
  it("refuses 0, decimals, blank and huge numbers", () => {
    expect(readFields("0").ok).toBe(false);
    expect(readFields("100.5").ok).toBe(false);
    expect(readFields("").ok).toBe(false);
    expect(readFields("5000").ok).toBe(false);
  });
});
