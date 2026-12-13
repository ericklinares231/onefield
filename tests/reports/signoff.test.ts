import { describe, expect, it } from "vitest";
import { initialsOf, signBlockers, signedText, signStatus, type SignedContent } from "@/lib/reports/signoff";

const content = (rows: string[][], problems: string[] = []): SignedContent => ({
  log: { problems, title: "t", header: [], rows: [] },
  sheet: { title: "s", header: [], rows, comments: [], key: [] },
});
const row = (code: string, fibers: string, result: string) => [code, "loc", "AB", "10.0 / 10.0", "15:00", "16:00", "60", "600", fibers, result];

describe("signing a daily log", () => {
  it("initials from the signer's name", () => {
    expect(initialsOf("Pat Rivera")).toBe("PR");
    expect(initialsOf("Ana María de la Cruz")).toBe("AMDL");
    expect(initialsOf("José-Luis Ñúñez")).toBe("JLN");
    expect(initialsOf("  ")).toBeNull();
    expect(initialsOf("Łukasz Ødegaard")).toBe("LO");
    expect(initialsOf("Æsa Strauß")).toBe("AS");
    expect(initialsOf("李 Wei")).toBeNull(); // no Latin form here: the signer is asked to fix their name
  });

  it("can't be signed while a sample isn't counted, a result isn't worked out, a TEM result is out, or anything is missing", () => {
    expect(signBlockers(content([row("01", "0/100", "NFO"), row("02", "1.5/100", "<0.01")]))).toEqual([]);
    expect(signBlockers(content([row("03", "Not counted yet", "Not counted yet")]))).toEqual(["Sample 03: not counted yet."]);
    expect(signBlockers(content([row("04", "1/100", "Not worked out")]))[0]).toMatch(/^Sample 04: the result isn't worked out/);
    expect(signBlockers(content([row("05", "N/A", "TEM: from the lab")]))[0]).toMatch(/TEM result/);
    expect(signBlockers(content([], ["The visit isn't checked out yet."]))).toEqual(["The visit isn't checked out yet."]);
  });

  it("signed, changed since signed, or not signed yet", () => {
    const latest = { contentHash: "a".repeat(64), signedAt: "2026-12-12T20:00:00Z", signerName: "Test Reviewer" };
    expect(signStatus(null, "x")).toEqual({ kind: "unsigned" });
    expect(signStatus(latest, "a".repeat(64))).toMatchObject({ kind: "signed", by: "Test Reviewer" });
    expect(signStatus(latest, "b".repeat(64))).toMatchObject({ kind: "changed" });
  });

  it("the signed date in the visit's own time zone", () => {
    expect(signedText("2026-10-30T00:05:00Z", -240)).toBe("signed Oct 29, 2026 20:05");
  });
});
