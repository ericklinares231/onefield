// Checks a job's setup before and while it runs. They raise flags for the
// office to resolve; they never block the tech from starting work.

export type JobType = "asbestos_monitoring" | "mold_assessment";
export type MaterialCategory = "friable" | "category_1" | "category_2";

export type JobSetupInput = {
  jobType: JobType;
  /** Two-letter state code, e.g. "VA". */
  state: string;
  neshapNoticeDate: string | null;
  doliNoticeDate: string | null;
  assignedTechs: number;
  materials: { category: MaterialCategory | null; confirmed: boolean }[];
};

export type SetupFlag = {
  code: "no-tech" | "neshap-missing" | "doli-missing" | "unconfirmed-materials" | "no-materials";
  level: "warning" | "info";
  message: string;
};

export function checkJobSetup(job: JobSetupInput): SetupFlag[] {
  const flags: SetupFlag[] = [];

  if (job.assignedTechs === 0) {
    flags.push({ code: "no-tech", level: "warning", message: "No tech assigned yet." });
  }

  if (job.jobType === "asbestos_monitoring") {
    if (!job.neshapNoticeDate) {
      flags.push({
        code: "neshap-missing",
        level: "warning",
        message: "NESHAP notification date is missing.",
      });
    }

    // Virginia requires a DOLI notice before friable asbestos is removed.
    const hasFriable = job.materials.some((m) => m.category === "friable");
    if (job.state === "VA" && hasFriable && !job.doliNoticeDate) {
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
