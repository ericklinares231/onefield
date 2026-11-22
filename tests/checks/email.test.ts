import { describe, expect, it } from "vitest";
import { normalizeEmail } from "@/lib/checks/email";

describe("normalizeEmail", () => {
  it("trims and lower-cases an address", () => {
    expect(normalizeEmail("  Tech.One@Example.TEST ")).toBe("tech.one@example.test");
  });
  it("refuses things that are not an address", () => {
    for (const bad of ["", "tech", "tech@", "@example.test", "tech@example", "two words@example.test"]) {
      expect(normalizeEmail(bad)).toBeNull();
    }
  });
});
