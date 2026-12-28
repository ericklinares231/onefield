import "server-only";
// Everything the final report page and its actions need, read with the
// signed-in person's own client: the firm's office, or a tech assigned to the
// job (anyone else gets "page not found").

import { notFound } from "next/navigation";
import type { JobType } from "@/lib/checks/job-setup";
import { getFinalReport, getFirmWording, loadReportSources, type SourceVisit, type StoredReport } from "@/lib/db/final-reports";
import { getJob, type Job } from "@/lib/db/jobs";
import { listMaterials } from "@/lib/db/materials";
import { type MyFirm, requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { RESIDENTIAL } from "@/lib/checks/notices";
import { buildFinalReport, type FinalReport, type FinalReportInput, recordTexts, type ReportKind } from "@/lib/reports/final-report";

const KIND: Partial<Record<JobType, ReportKind>> = {
  asbestos_monitoring: "monitoring",
  asbestos_clearance_md: "clearance",
  asbestos_clearance_va: "clearance",
};

/** Whether this kind of job has a final report in OneField yet (mold reports come later). */
export const hasFinalReport = (jobType: string): boolean => Object.hasOwn(KIND, jobType);

export type ReportContext = {
  userId: string;
  firm: MyFirm;
  job: Job;
  input: FinalReportInput;
  report: FinalReport;
  stored: StoredReport | null;
  /** Problems with the sources (unsigned or changed daily logs, unconfirmed materials, settings), before the report's own. */
  sourceProblems: string[];
  records: Map<string, string>;
  /** Visits that keep the report from being made, or were left out of it. */
  visitNotes: SourceVisit[];
};

/** The job's access check, then the report as it is now. */
export async function requireReportJob(firmId: string, jobId: string): Promise<{ userId: string; firm: MyFirm; job: Job }> {
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const job = await getJob(firmId, jobId); // a tech sees only jobs they're assigned to
  if (!job) notFound();
  return { userId: user.id, firm, job };
}

export async function loadReportContext(firmId: string, jobId: string): Promise<ReportContext> {
  const { userId, firm, job } = await requireReportJob(firmId, jobId);
  const kind = KIND[job.jobType];
  if (!kind) notFound(); // mold reports come later
  const [sources, wording, stored, materials] = await Promise.all([
    loadReportSources(firmId, jobId, job.state),
    getFirmWording(firmId),
    getFinalReport(firmId, jobId),
    listMaterials(firmId, jobId),
  ]);
  const sourceProblems = [...sources.problems];
  const unconfirmed = materials.filter((m) => !m.confirmed).length;
  if (unconfirmed) sourceProblems.push(`${unconfirmed} material row${unconfirmed === 1 ? " isn't" : "s aren't"} confirmed by a reviewer yet (job page).`);
  const input: FinalReportInput = {
    kind,
    state: job.state,
    clientName: job.clientName,
    address: job.address,
    wording: wording.wording,
    facts: stored?.letter ?? null,
    scope: materials
      .filter((m) => m.confirmed)
      .map((m) => ({ location: [m.workArea, m.locations].filter((x) => x?.trim()).join(" - "), material: m.material })),
    visits: sources.visits,
    clearanceMinimum: sources.clearanceMinimum,
    clearanceShortfalls: sources.clearanceShortfalls,
    notices: {
      neshap: job.neshapNoticeDate,
      doli: job.doliNoticeDate,
      permits: job.permitNumbers,
      notNeeded: job.noticesNotNeeded,
      // Virginia DOLI for friable material: required unless the job is residential (the job-setup rule).
      doliRequired: job.state === "VA" && materials.some((m) => m.category === "friable") && job.noticesNotNeeded !== RESIDENTIAL,
    },
    sections: stored?.sections ?? null,
    draftedFrom: stored?.sections ? stored.basedOn : null,
  };
  return { userId, firm, job, input, report: buildFinalReport(input), stored, sourceProblems, records: recordTexts(input), visitNotes: sources.visitNotes };
}
