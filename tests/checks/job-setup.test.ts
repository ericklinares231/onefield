import { describe, expect, it } from "vitest";
import { checkJobSetup, isAsbestosJob, type JobSetupInput } from "@/lib/checks/job-setup";

const base: JobSetupInput = {
  jobType: "asbestos_monitoring",
  state: "VA",
  neshapNoticeDate: "2026-10-20",
  doliNoticeDate: null,
  noticesNotNeeded: null,
  permitNumbers: "P-12345 (test)",
  assignedTechs: 1,
  materials: [{ category: "category_1", confirmed: true }],
};

const codes = (job: JobSetupInput) => checkJobSetup(job).map((f) => f.code);

describe("checkJobSetup", () => {
  it("a complete job has no flags", () => {
    expect(codes(base)).toEqual([]);
  });

  // Required case: a Virginia job with friable material and no DOLI date.
  it("flags a Virginia job with friable material and no DOLI notice date", () => {
    const job = { ...base, materials: [{ category: "friable" as const, confirmed: true }] };
    expect(codes(job)).toContain("doli-missing");
  });
  it("does not flag DOLI once the date is entered", () => {
    const job = {
      ...base,
      doliNoticeDate: "2026-10-10",
      materials: [{ category: "friable" as const, confirmed: true }],
    };
    expect(codes(job)).not.toContain("doli-missing");
  });
  it("does not ask for DOLI outside Virginia", () => {
    const job = { ...base, state: "MD", materials: [{ category: "friable" as const, confirmed: true }] };
    expect(codes(job)).not.toContain("doli-missing");
  });
  it("does not ask for DOLI when nothing is friable", () => {
    expect(codes(base)).not.toContain("doli-missing");
  });

  it("flags a missing NESHAP date on asbestos jobs only", () => {
    expect(codes({ ...base, neshapNoticeDate: null })).toContain("neshap-missing");
    expect(codes({ ...base, jobType: "mold_assessment", neshapNoticeDate: null })).not.toContain(
      "neshap-missing",
    );
  });

  it("flags a job with no tech assigned", () => {
    expect(codes({ ...base, assignedTechs: 0 })).toContain("no-tech");
  });

  it("counts unconfirmed material rows", () => {
    const flags = checkJobSetup({
      ...base,
      materials: [
        { category: null, confirmed: false },
        { category: "category_2", confirmed: false },
        { category: "category_1", confirmed: true },
      ],
    });
    const flag = flags.find((f) => f.code === "unconfirmed-materials");
    expect(flag?.message).toBe("2 material rows need a reviewer's confirmation.");
  });

  it("notes (but does not warn about) an address-only job with no material list", () => {
    const flag = checkJobSetup({ ...base, materials: [] }).find((f) => f.code === "no-materials");
    expect(flag?.level).toBe("info");
  });

  describe("final clearance types", () => {
    const va: JobSetupInput = { ...base, jobType: "asbestos_clearance_va", state: "VA" };
    const md: JobSetupInput = { ...base, jobType: "asbestos_clearance_md", state: "MD" };

    it("a VA clearance on a VA job and an MD clearance on an MD job have no flags", () => {
      expect(codes(va)).toEqual([]);
      expect(codes(md)).toEqual([]);
    });

    it("a VA clearance type on an MD job is flagged, and the other way round", () => {
      expect(codes({ ...va, state: "MD" })).toContain("type-state-mismatch");
      expect(codes({ ...md, state: "VA" })).toContain("type-state-mismatch");
    });

    it("gets the same notice checks as monitoring", () => {
      expect(codes({ ...md, neshapNoticeDate: null })).toContain("neshap-missing");
      const friable = { ...va, materials: [{ category: "friable" as const, confirmed: true }] };
      expect(codes(friable)).toContain("doli-missing");
    });

    it("monitoring and mold jobs are never flagged for type and state", () => {
      expect(codes({ ...base, state: "MD" })).not.toContain("type-state-mismatch");
      expect(codes({ ...base, jobType: "mold_assessment", state: "DC" })).not.toContain("type-state-mismatch");
    });
  });
});

describe("which job types are asbestos", () => {
  it("lists the three asbestos types by name; mold is not asbestos", () => {
    expect(isAsbestosJob("asbestos_monitoring")).toBe(true);
    expect(isAsbestosJob("asbestos_clearance_va")).toBe(true);
    expect(isAsbestosJob("asbestos_clearance_md")).toBe(true);
    expect(isAsbestosJob("mold_assessment")).toBe(false);
  });
});

describe("permit numbers (CLAUDE.md core rules: they print on the report; a missing one is flagged)", () => {
  it("a missing permit number is flagged; not when the office marked permits not needed", () => {
    expect(checkJobSetup({ ...base, permitNumbers: " " }).map((f) => f.code)).toContain("permit-missing");
    expect(checkJobSetup({ ...base, permitNumbers: null, noticesNotNeeded: "Residential" }).map((f) => f.code)).not.toContain("permit-missing");
    expect(checkJobSetup(base).map((f) => f.code)).not.toContain("permit-missing");
  });
});
