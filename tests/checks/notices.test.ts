import { describe, expect, it } from "vitest";
import { checkJobSetup, type JobSetupInput } from "@/lib/checks/job-setup";
import { readNoticesChoice } from "@/lib/checks/notices";

describe("readNoticesChoice", () => {
  it("needed: no reason stored", () => {
    expect(readNoticesChoice({ needed: "yes", reason: "residential", other: "x" })).toEqual({ notNeeded: null });
  });
  it("not needed, residential", () => {
    expect(readNoticesChoice({ needed: "no", reason: "residential", other: "" })).toEqual({ notNeeded: "Residential" });
  });
  it("not needed, other: the typed reason, tidied", () => {
    expect(readNoticesChoice({ needed: "no", reason: "other", other: "  Notice filed by   the contractor " })).toEqual({
      notNeeded: "Notice filed by the contractor",
    });
  });
  it("not needed with no reason is refused, never guessed", () => {
    expect(readNoticesChoice({ needed: "no", reason: "", other: "" })).toEqual({ problem: "reason" });
    expect(readNoticesChoice({ needed: "no", reason: "other", other: "   " })).toEqual({ problem: "reason" });
  });
  it("nothing picked is refused", () => {
    expect(readNoticesChoice({ needed: "", reason: "", other: "" })).toEqual({ problem: "pick" });
  });
  it("a reason over 200 characters is refused", () => {
    expect(readNoticesChoice({ needed: "no", reason: "other", other: "x".repeat(201) })).toEqual({ problem: "too-long" });
  });
});

describe("setup checks when notifications aren't needed", () => {
  const job: JobSetupInput = {
    jobType: "asbestos_monitoring",
    state: "VA",
    neshapNoticeDate: null,
    doliNoticeDate: null,
    permitNumbers: null,
    noticesNotNeeded: null,
    assignedTechs: 1,
    materials: [{ category: "friable", confirmed: true }],
  };

  it("needed (default): missing NESHAP and DOLI are flagged as before", () => {
    const codes = checkJobSetup(job).map((f) => f.code);
    expect(codes).toContain("neshap-missing");
    expect(codes).toContain("doli-missing");
  });

  it("not needed: no NESHAP warning; the reviewer sees why instead", () => {
    const flags = checkJobSetup({ ...job, noticesNotNeeded: "Residential" });
    expect(flags.map((f) => f.code)).not.toContain("neshap-missing");
    expect(flags).toContainEqual({
      code: "notices-not-needed",
      level: "info",
      message: "Notifications and permits not needed: Residential.",
    });
  });

  it("Virginia DOLI doesn't apply to residential jobs: no DOLI warning when marked Residential", () => {
    const codes = checkJobSetup({ ...job, noticesNotNeeded: "Residential" }).map((f) => f.code);
    expect(codes).not.toContain("doli-missing");
  });

  it("any other not-needed reason keeps the Virginia DOLI warning for friable material", () => {
    const codes = checkJobSetup({ ...job, noticesNotNeeded: "Notice filed by the contractor" }).map((f) => f.code);
    expect(codes).toContain("doli-missing");
  });
});

describe("reason tidying", () => {
  it("a typed reason ending in a period doesn't get two", () => {
    expect(readNoticesChoice({ needed: "no", reason: "other", other: "Notice filed by contractor. " })).toEqual({
      notNeeded: "Notice filed by contractor",
    });
  });
});

describe("Residential only from its own button", () => {
  it("typing residential under Other is refused: tap Residential", () => {
    for (const typed of ["residential", "Residential", "Residential home", " RESIDENTIAL "]) {
      expect(readNoticesChoice({ needed: "no", reason: "other", other: typed }), typed).toEqual({ problem: "use-residential" });
    }
  });
  it("a reason that only mentions it later is fine", () => {
    expect(readNoticesChoice({ needed: "no", reason: "other", other: "Not residential; notice filed by contractor" })).toEqual({
      notNeeded: "Not residential; notice filed by contractor",
    });
  });
});
