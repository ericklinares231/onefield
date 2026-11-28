import { describe, expect, it } from "vitest";
import { checkNewJob, type NewJobInput } from "@/lib/checks/new-job";

const base: NewJobInput = {
  jobType: "asbestos_monitoring",
  clientName: "Test Client",
  jobNumber: "",
  address: "1 Test St, Laurel, MD 20707",
  state: "md",
};

describe("checkNewJob: type of job", () => {
  it("accepts every type in the list", () => {
    // Each with a state it fits (a clearance type is tied to its own state).
    for (const [jobType, state] of [["asbestos_monitoring", "md"], ["asbestos_clearance_va", "va"], ["asbestos_clearance_md", "md"], ["mold_assessment", "md"]]) {
      expect(checkNewJob({ ...base, jobType, state })).toHaveProperty("job.jobType", jobType);
    }
  });

  it("refuses a missing or unknown type", () => {
    expect(checkNewJob({ ...base, jobType: "" })).toEqual({ problem: "type" });
    expect(checkNewJob({ ...base, jobType: "asbestos_clearance" })).toEqual({ problem: "type" });
  });
});

describe("final clearance type must match the job's state", () => {
  const base = { clientName: "Test Client", jobNumber: "", address: "100 Test Street" };
  it("clearance (VA) on a Maryland job is refused at creation", () => {
    expect(checkNewJob({ ...base, jobType: "asbestos_clearance_va", state: "MD" })).toEqual({ problem: "type-state" });
    expect(checkNewJob({ ...base, jobType: "asbestos_clearance_md", state: "va" })).toEqual({ problem: "type-state" });
  });
  it("matching state is accepted", () => {
    expect("job" in checkNewJob({ ...base, jobType: "asbestos_clearance_md", state: "md" })).toBe(true);
  });
});
