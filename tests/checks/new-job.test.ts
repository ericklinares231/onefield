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
    for (const jobType of ["asbestos_monitoring", "asbestos_clearance_va", "asbestos_clearance_md", "mold_assessment"]) {
      expect(checkNewJob({ ...base, jobType })).toHaveProperty("job.jobType", jobType);
    }
  });

  it("refuses a missing or unknown type", () => {
    expect(checkNewJob({ ...base, jobType: "" })).toEqual({ problem: "type" });
    expect(checkNewJob({ ...base, jobType: "asbestos_clearance" })).toEqual({ problem: "type" });
  });
});
