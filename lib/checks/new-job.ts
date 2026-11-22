// Checks the details typed for a new job, whether typed by hand or filled in
// from a document. One set of rules for both ways of creating a job.

import type { JobType } from "./job-setup";

export type NewJobInput = {
  jobType: string;
  clientName: string;
  jobNumber: string;
  address: string;
  state: string;
};

export type NewJobProblem = "type" | "client" | "address" | "state";

export type CheckedJob = {
  jobType: JobType;
  clientName: string;
  jobNumber: string | null;
  address: string;
  state: string;
};

export function checkNewJob(input: NewJobInput): { job: CheckedJob } | { problem: NewJobProblem } {
  const jobType = input.jobType.trim();
  const clientName = input.clientName.trim();
  const address = input.address.trim();
  const state = input.state.trim().toUpperCase();
  if (jobType !== "asbestos_monitoring" && jobType !== "mold_assessment") return { problem: "type" };
  if (!clientName) return { problem: "client" };
  if (!address) return { problem: "address" };
  if (!/^[A-Z]{2}$/.test(state)) return { problem: "state" };
  return {
    job: { jobType, clientName, jobNumber: input.jobNumber.trim() || null, address, state },
  };
}

/** What to show for each problem, on both new-job screens. */
export const NEW_JOB_PROBLEM_TEXT: Record<NewJobProblem, string> = {
  type: "Choose the type of job.",
  client: "Enter the client's name.",
  address: "Enter the job address.",
  state: "Enter the state as two letters, e.g. VA.",
};
