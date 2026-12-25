import { RESIDENTIAL } from "./notices";

// Checks a job's setup before and while it runs. They raise flags for the
// office to resolve; they never block the tech from starting work.

/** Every job type, in the order the "Type of job" list shows them. */
export const JOB_TYPES = [
  "asbestos_monitoring",
  "asbestos_clearance_va",
  "asbestos_clearance_md",
  "mold_assessment",
] as const;
export type JobType = (typeof JOB_TYPES)[number];

export function isJobType(value: string): value is JobType {
  return (JOB_TYPES as readonly string[]).includes(value);
}

/** Asbestos jobs share the notice checks (NESHAP, DOLI) and the notices section.
 *  Listed by name, so a new job type is never treated as asbestos by accident. */
const ASBESTOS_TYPES: ReadonlySet<JobType> = new Set<JobType>(["asbestos_monitoring", "asbestos_clearance_va", "asbestos_clearance_md"]);
export function isAsbestosJob(jobType: JobType): boolean {
  return ASBESTOS_TYPES.has(jobType);
}

/** Final clearance types are tied to one state; other types follow the State box. */
const CLEARANCE_STATE: Partial<Record<JobType, string>> = {
  asbestos_clearance_va: "VA",
  asbestos_clearance_md: "MD",
};

/** The state a job type is tied to (final clearance), or null for any state. */
export function stateForType(jobType: JobType): string | null {
  return CLEARANCE_STATE[jobType] ?? null;
}
export type MaterialCategory = "friable" | "category_1" | "category_2";

export type JobSetupInput = {
  jobType: JobType;
  /** Two-letter state code, e.g. "VA". */
  state: string;
  neshapNoticeDate: string | null;
  doliNoticeDate: string | null;
  /** Why the job needs no notifications or permits (e.g. "Residential"); null = needed. */
  noticesNotNeeded: string | null;
  /** The permit numbers as typed; null when none were entered. */
  permitNumbers: string | null;
  assignedTechs: number;
  materials: { category: MaterialCategory | null; confirmed: boolean }[];
};

export type SetupFlag = {
  code:
    | "no-tech"
    | "type-state-mismatch"
    | "neshap-missing"
    | "doli-missing"
    | "notices-not-needed"
    | "permit-missing"
    | "unconfirmed-materials"
    | "no-materials";
  level: "warning" | "info";
  message: string;
};

export function checkJobSetup(job: JobSetupInput): SetupFlag[] {
  const flags: SetupFlag[] = [];

  if (job.assignedTechs === 0) {
    flags.push({ code: "no-tech", level: "warning", message: "No one is assigned to do the visits yet." });
  }

  const typeState = stateForType(job.jobType);
  if (typeState && job.state !== typeState) {
    flags.push({
      code: "type-state-mismatch",
      level: "warning",
      message: `Job type is final clearance (${typeState}) but the job's state is ${job.state}. The reviewer should check which is right.`,
    });
  }

  if (isAsbestosJob(job.jobType) && job.noticesNotNeeded) {
    // Marked not needed by the office, with a reason: the reviewer sees why.
    flags.push({
      code: "notices-not-needed",
      level: "info",
      message: `Notifications and permits not needed: ${job.noticesNotNeeded}.`,
    });
  }

  if (isAsbestosJob(job.jobType)) {
    if (!job.noticesNotNeeded && !job.neshapNoticeDate) {
      flags.push({
        code: "neshap-missing",
        level: "warning",
        message: "NESHAP notification date is missing.",
      });
    }

    // Permit numbers print on the report; a missing one is flagged (CLAUDE.md core rules).
    if (!job.noticesNotNeeded && !job.permitNumbers?.trim()) {
      flags.push({ code: "permit-missing", level: "warning", message: "Permit number is missing." });
    }

    // Virginia requires a DOLI notice before friable asbestos is removed.
    const hasFriable = job.materials.some((m) => m.category === "friable");
    // Virginia DOLI doesn't apply to residential jobs (pilot firm's IH,
    // 2026-11-28). Any other "not needed" reason keeps the DOLI check.
    if (job.state === "VA" && hasFriable && !job.doliNoticeDate && job.noticesNotNeeded !== RESIDENTIAL) {
      flags.push({
        code: "doli-missing",
        level: "warning",
        message: "Virginia job with friable material: DOLI notice date is missing.",
      });
    }

    if (job.materials.length === 0) {
      flags.push({
        code: "no-materials",
        level: "info",
        message: "No material list yet. Add it from the inspection report, or the tech will enter it on site.",
      });
    }
  }

  const unconfirmed = job.materials.filter((m) => !m.confirmed).length;
  if (unconfirmed > 0) {
    flags.push({
      code: "unconfirmed-materials",
      level: "warning",
      message: `${unconfirmed} material ${unconfirmed === 1 ? "row needs" : "rows need"} a reviewer's confirmation.`,
    });
  }

  return flags;
}
