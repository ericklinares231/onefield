import { describe, expect, it } from "vitest";
import { passwordProblem } from "@/lib/checks/password";

describe("passwordProblem", () => {
  it("accepts 10 or more characters typed the same twice", () => {
    expect(passwordProblem("correct-horse-9", "correct-horse-9")).toBeNull();
  });
  it("refuses fewer than 10", () => {
    expect(passwordProblem("short1", "short1")).toBe("Use at least 10 characters.");
  });
  it("refuses two different entries", () => {
    expect(passwordProblem("correct-horse-9", "correct-horse-8")).toMatch(/don't match/);
  });
  it("refuses spaces at the ends (they're easy to type by mistake)", () => {
    expect(passwordProblem(" correct-horse-9", " correct-horse-9")).toMatch(/spaces/);
  });
  it("refuses more than 72 bytes (only the first 72 would count)", () => {
    const long = "a".repeat(73);
    expect(passwordProblem(long, long)).toMatch(/too long/);
  });
});
