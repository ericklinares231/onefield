import { describe, expect, it } from "vitest";
import { type DashVisit, fromDashboard, needsAttention, type ShortfallVisit } from "@/lib/checks/dashboard";

const now = new Date("2026-11-28T15:00:00Z");
const visit = (over: Partial<DashVisit>): DashVisit => ({
  id: "v1",
  jobId: "j1",
  jobAddress: "100 Test Street",
  techName: "Tech A",
  checkedInAt: "2026-11-28T11:00:00Z",
  checkedOutAt: null,
  hasDetails: false,
  ...over,
});
const run = (visits: DashVisit[], extra: Partial<Parameters<typeof needsAttention>[0]> = {}) =>
  needsAttention({ visits, jobs: [], failedSaves: null, ...extra }, "f1", now);

describe("needsAttention", () => {
  it("someone on site now for 4 hours is not a problem", () => {
    expect(run([visit({})])).toEqual([]);
  });

  it("checked in 14+ hours ago and still open: forgot to check out?", () => {
    const [item] = run([visit({ checkedInAt: "2026-11-27T23:00:00Z" })]);
    expect(item.text).toBe("Tech A has been checked in at 100 Test Street for 16 hours. Forgot to check out?");
    expect(item.href).toBe("/firms/f1/jobs/j1?from=dashboard");
  });

  it("checked out without visit details links to that visit", () => {
    const [item] = run([visit({ checkedOutAt: "2026-11-28T12:00:00Z" })]);
    expect(item.text).toContain("without visit details");
    expect(item.href).toBe("/firms/f1/jobs/j1/visits/v1?from=dashboard#details");
  });

  it("checked out with details is fine", () => {
    expect(run([visit({ checkedOutAt: "2026-11-28T12:00:00Z", hasDetails: true })])).toEqual([]);
  });

  it("failed saves only when counted (admins) and above zero", () => {
    expect(run([], { failedSaves: null })).toEqual([]);
    expect(run([], { failedSaves: 0 })).toEqual([]);
    expect(run([], { failedSaves: 1 })[0].text).toBe("1 field save failed in the last 7 days.");
    expect(run([], { failedSaves: 3 })[0].text).toBe("3 field saves failed in the last 7 days.");
  });

  it("setup checks: one line per job with its first warning; info-only jobs aren't listed", () => {
    const items = run([], {
      jobs: [
        {
          id: "j2",
          address: "12 Sample Ct",
          flags: [
            { code: "neshap-missing", level: "warning", message: "NESHAP notification date is missing." },
            { code: "no-tech", level: "warning", message: "No one is assigned to do the visits yet." },
          ],
        },
        { id: "j3", address: "1 Quiet Rd", flags: [{ code: "no-materials", level: "info", message: "No materials yet." }] },
      ],
    });
    expect(items).toEqual([{ key: "setup-j2", text: "12 Sample Ct: NESHAP notification date is missing. (+1 more)", href: "/firms/f1/jobs/j2?from=dashboard#setup" }]);
  });

  it("most urgent first: forgotten check-out, missing details, failed saves, then setup", () => {
    const items = run(
      [visit({ id: "a", checkedOutAt: "2026-11-28T12:00:00Z" }), visit({ id: "b", checkedInAt: "2026-11-27T20:00:00Z" })],
      { failedSaves: 2, jobs: [{ id: "j9", address: "X", flags: [{ code: "no-tech", level: "warning", message: "No one is assigned to do the visits yet." }] }] },
    );
    expect(items.map((i) => i.key)).toEqual(["open-b", "details-a", "saves", "setup-j9"]);
  });
  describe("sampling shortfalls", () => {
    const short = ["Basement: background samples 1 of 2 (firm minimum)", "W1 (J.D.): excursion samples 0 of 1 (firm minimum)"];
    const sv = (over: Partial<ShortfallVisit>): ShortfallVisit => ({
      id: "v1",
      jobId: "j1",
      jobAddress: "100 Test Street",
      techName: "Tech A",
      checkedOutAt: "2026-11-27T18:00:00Z",
      lines: short,
      ...over,
    });
    const runShort = (shortfalls: ShortfallVisit[], failedSaves: number | null = null) => run([], { shortfalls, failedSaves });

    it("a checked-out visit short of its minimums is listed with its first shortfall, linking to the visit", () => {
      expect(runShort([sv({})])).toEqual([
        {
          key: "minimums-v1",
          text: "Tech A's visit at 100 Test Street is short of the sampling minimums: Basement: background samples 1 of 2 (firm minimum) (+1 more)",
          href: "/firms/f1/jobs/j1/visits/v1?from=dashboard#minimums",
        },
      ]);
    });

    it("a visit that met its minimums isn't listed", () => {
      expect(runShort([sv({ lines: [] })])).toEqual([]);
    });

    it("an open visit isn't listed: the IH may still take samples", () => {
      expect(runShort([sv({ checkedOutAt: null })])).toEqual([]);
    });

    it("listed for 7 days after check-out, then dropped", () => {
      expect(runShort([sv({ checkedOutAt: "2026-11-21T15:00:00Z" })])).toHaveLength(1);
      expect(runShort([sv({ checkedOutAt: "2026-11-21T14:59:00Z" })])).toEqual([]);
    });

    it("a visit that couldn't be checked is listed as such, not dropped", () => {
      expect(runShort([sv({ lines: [], error: true })])[0].text).toBe(
        "Tech A's visit at 100 Test Street: the sampling minimums couldn't be checked. Open the visit.",
      );
    });

    it("comes after missing visit details and before failed saves", () => {
      const items = run([visit({ id: "a", checkedOutAt: "2026-11-27T18:00:00Z" })], { shortfalls: [sv({ id: "a" })], failedSaves: 1 });
      expect(items.map((i) => i.key)).toEqual(["details-a", "minimums-a", "saves"]);
    });
  });
});

describe("needsAttention: daily logs to sign", () => {
  it("a daily log waiting for a signature comes first and opens the visit", () => {
    const items = run([visit({ id: "v2", checkedOutAt: "2026-11-28T12:00:00Z" })], {
      toSign: [{ id: "v9", jobId: "j9", jobAddress: "9 Example Ct", techName: "Tech B", problem: null }],
    });
    expect(items[0]).toEqual({ key: "sign-v9", text: "Sign the daily log: 9 Example Ct (Tech B's visit).", href: "/firms/f1/jobs/j9/visits/v9?from=dashboard#sign" });
    expect(items).toHaveLength(2);
  });
});

describe("needsAttention: each item opens the exact spot (owner, 2026-12-26)", () => {
  it("a daily log that can't be made isn't offered for signing: it says why and opens the daily log part", () => {
    const [item] = run([], {
      toSign: [{ id: "v9", jobId: "j9", jobAddress: "9 Example Ct", techName: "Tech B", problem: "No work area was recorded on this visit (no briefing or sample)." }],
    });
    expect(item.text).toBe("Tech B's daily log at 9 Example Ct can't be made yet: No work area was recorded on this visit (no briefing or sample).");
    expect(item.text).not.toMatch(/^Sign/);
    expect(item.href).toBe("/firms/f1/jobs/j9/visits/v9?from=dashboard#daily-log");
  });
  it("missing visit details open the visit details part", () => {
    const [item] = run([visit({ checkedOutAt: "2026-11-28T12:00:00Z" })]);
    expect(item.href).toBe("/firms/f1/jobs/j1/visits/v1?from=dashboard#details");
  });
});

describe("needsAttention: final reports to sign (2026-12-27)", () => {
  const fr = { jobId: "j7", jobAddress: "7 Example Rd", changed: false, problem: null };
  it("a final report never signed opens the report's Sign panel, right after the daily logs", () => {
    const items = run([], {
      toSign: [{ id: "v9", jobId: "j9", jobAddress: "9 Example Ct", techName: "Tech B", problem: null }],
      finalToSign: [fr],
      failedSaves: 1,
    });
    expect(items.map((i) => i.key)).toEqual(["sign-v9", "final-j7", "saves"]);
    expect(items[1].text).toBe("Sign the final report: 7 Example Rd.");
    expect(items[1].href).toBe("/firms/f1/jobs/j7/report?from=dashboard#sign");
  });

  it("changed since it was signed: sign again", () => {
    const [item] = run([], { finalToSign: [{ ...fr, changed: true }] });
    expect(item.text).toBe("Sign the final report again: 7 Example Rd (changed since it was signed).");
    expect(item.href).toBe("/firms/f1/jobs/j7/report?from=dashboard#sign");
  });

  it("can't be signed yet: says why and opens the report's top, where the problems are listed", () => {
    const [item] = run([], { finalToSign: [{ ...fr, problem: "The daily log of Dec 12, 2026 isn't signed yet" }] });
    expect(item.text).toBe("The final report for 7 Example Rd can't be signed yet: The daily log of Dec 12, 2026 isn't signed yet.");
    expect(item.href).toBe("/firms/f1/jobs/j7/report?from=dashboard");
  });

  it("signed, then changed and blocked: says the signed copy changed", () => {
    const [item] = run([], { finalToSign: [{ ...fr, changed: true, problem: "A material row isn't confirmed" }] });
    expect(item.text).toBe("The signed final report for 7 Example Rd changed and can't be signed again yet: A material row isn't confirmed.");
  });
});

describe("needsAttention: cancelled jobs aren't listed (2026-12-27)", () => {
  it("no sign, final report, details, shortfall or setup item for a cancelled job; a forgotten check-out still shows", () => {
    const items = run([visit({ checkedInAt: "2026-11-27T20:00:00Z" }), visit({ id: "v2", checkedOutAt: "2026-11-28T12:00:00Z" })], {
      toSign: [{ id: "v3", jobId: "j1", jobAddress: "100 Test Street", techName: "Tech A", problem: null }],
      finalToSign: [{ jobId: "j1", jobAddress: "100 Test Street", changed: false, problem: null }],
      shortfalls: [{ id: "v2", jobId: "j1", jobAddress: "100 Test Street", techName: "Tech A", checkedOutAt: "2026-11-28T12:00:00Z", lines: ["1 of 2 background samples."] }],
      jobs: [{ id: "j1", address: "100 Test Street", flags: [{ code: "no-tech", level: "warning", message: "No one is assigned." } as never] }],
      cancelledJobIds: new Set(["j1"]),
    });
    expect(items.map((i) => i.key)).toEqual(["open-v1"]);
  });

  it("other jobs still show", () => {
    const items = run([], { finalToSign: [{ jobId: "j2", jobAddress: "2 Example Rd", changed: false, problem: null }], cancelledJobIds: new Set(["j1"]) });
    expect(items.map((i) => i.key)).toEqual(["final-j2"]);
  });
});

describe("fromDashboard", () => {
  it("adds 'came from the Dashboard' before the spot", () => {
    expect(fromDashboard("/firms/f1/jobs/j1/visits/v1#sign")).toBe("/firms/f1/jobs/j1/visits/v1?from=dashboard#sign");
    expect(fromDashboard("/firms/f1/saves")).toBe("/firms/f1/saves?from=dashboard");
  });
});
