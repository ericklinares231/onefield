import Link from "next/link";
import { notFound } from "next/navigation";
import { JOB_STATUS_LABEL, JOB_TYPE_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import { checkJobSetup, isAsbestosJob } from "@/lib/checks/job-setup";
import { NOTICES_PROBLEM_TEXT } from "@/lib/checks/notices";
import { listAssignments } from "@/lib/db/job-people";
import { getJob, takesFieldWork } from "@/lib/db/jobs";
import { listJobDocuments } from "@/lib/db/documents";
import { listMaterials } from "@/lib/db/materials";
import { latestDetailsFor } from "@/lib/db/visit-details";
import { getMyOpenVisit, listJobVisits } from "@/lib/db/visits";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { getTeam } from "@/lib/db/team";
import {
  addMaterialAction,
  assignTech,
  changeStatus,
  confirmMaterialAction,
  deleteJobAction,
  deleteMaterialAction,
  saveNotices,
  setWorkAreaAction,
  unassignTech,
  cancelJobAction,
  restoreJobAction,
} from "./actions";
import { DocumentsSection } from "./documents-section";
import { VisitsSection } from "./visits-section";
import { MaterialsSection } from "./materials-section";
import { DeleteJobSection } from "./delete-job-section";
import { NoticesForm } from "./notices-form";
import { PeopleSection, StatusControl } from "./office-sections";
import { Flag } from "@/components/flag";
import f from "@/components/field.module.css";

const MESSAGES: Record<string, { text: string; ok: boolean }> = {
  created: { text: "Job created. Assign who does the visits and add the material list.", ok: true },
  "created-from-document": {
    text: "Job created from the document. Give each row a work area, then confirm it against its page.",
    ok: true,
  },
  "created-quick": {
    text: "Job created from your line. The material rows wait for a reviewer to confirm them; assign who does the visits below if you haven't.",
    ok: true,
  },
  "work-area-saved": { text: "Work area saved.", ok: true },
  "work-area-missing": { text: "Type a work area first.", ok: false },
  "needs-work-area": { text: "Give that row a work area before confirming it.", ok: false },
  "checked-out": { text: "Checked out. Your visit is saved.", ok: true },
  "has-visits": { text: "This job has field work recorded, so it can't be deleted.", ok: false },
  "type-delete": { text: "Type the word delete to confirm, then tap Delete job.", ok: false },
  "notices-saved": { text: "Notifications saved.", ok: true },
  "notices-pick": { text: NOTICES_PROBLEM_TEXT.pick, ok: false },
  "notices-reason": { text: NOTICES_PROBLEM_TEXT.reason, ok: false },
  "notices-too-long": { text: NOTICES_PROBLEM_TEXT["too-long"], ok: false },
  "notices-use-residential": { text: NOTICES_PROBLEM_TEXT["use-residential"], ok: false },
  "status-saved": { text: "Job status updated.", ok: true },
  cancelled: { text: "Job cancelled. Its visits and records stay; it takes no new visits.", ok: true },
  restored: { text: "Job restored to Active.", ok: true },
  "cancelled-locked": { text: "This job is cancelled. Restore it first to change its status.", ok: false },
  "cancel-open-visit": { text: "Someone is checked in on this job. Cancel it after they check out.", ok: false },
  "cancel-not-allowed": { text: "Only a job with visits that isn't complete can be cancelled. A job with no visits can be deleted.", ok: false },
  "cancel-reason": { text: "Say why the job is cancelled.", ok: false },
  "cancel-reason-long": { text: "Keep the reason under 300 characters.", ok: false },
  assigned: { text: "Person assigned. They'll see this job on their home screen.", ok: true },
  "already-assigned": { text: "That person is already assigned.", ok: false },
  unassigned: { text: "Person removed from this job.", ok: true },
  "material-added": { text: "Material added.", ok: true },
  confirmed: { text: "Material confirmed.", ok: true },
  deleted: { text: "Material deleted.", ok: true },
  "material-in-scope": { text: "That row is in a visit's scope, so it can't be deleted.", ok: false },
  "material-missing": { text: "Enter the work area and the material.", ok: false },
  "bad-quantity": { text: "Enter a quantity above zero together with its unit (SF, LF or each).", ok: false },
  "bad-category": { text: "Choose a category from the list.", ok: false },
  "pick-tech": { text: "Choose someone to assign.", ok: false },
  "bad-date": { text: "Enter dates using the date picker.", ok: false },
};

export default async function JobPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/[jobId]">) {
  const { firmId, jobId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const isOffice = firm.role !== "tech";

  const job = await getJob(firmId, jobId);
  if (!job) notFound();

  const [materials, assigned, team, documents, visits, openVisit] = await Promise.all([
    listMaterials(firmId, jobId),
    listAssignments(firmId, jobId),
    isOffice ? getTeam(firmId) : Promise.resolve(null),
    listJobDocuments(firmId, jobId),
    listJobVisits(firmId, jobId),
    getMyOpenVisit(user.id),
  ]);
  const isAssigned = assigned.some((a) => a.userId === user.id);
  // The signed-in tech's checked-out visits whose details (daily report header) aren't filled in.
  const mine = visits.filter((v) => v.userId === user.id && v.checkedOutAt !== null);
  const withDetails = await latestDetailsFor(firmId, mine.map((v) => v.id));
  const detailsMissing = mine.filter((v) => !withDetails.has(v.id)).map((v) => v.id);

  const flags = checkJobSetup({
    jobType: job.jobType,
    state: job.state,
    neshapNoticeDate: job.neshapNoticeDate,
    doliNoticeDate: job.doliNoticeDate,
    noticesNotNeeded: job.noticesNotNeeded,
    permitNumbers: job.permitNumbers,
    assignedTechs: assigned.length,
    materials: materials.map((m) => ({ category: m.category, confirmed: m.confirmed })),
  });

  const msgKey = typeof query.msg === "string" ? query.msg : undefined;
  const message = msgKey ? MESSAGES[msgKey] : undefined;
  const bind = <A,>(fn: (firmId: string, jobId: string, formData: FormData) => Promise<A>) =>
    fn.bind(null, firmId, jobId) as (formData: FormData) => Promise<void>;

  return (
    <main className={styles.page}>
      {query.from === "dashboard" ? (
        <Link href={`/firms/${firmId}`} className={styles.back}>
          ← Dashboard
        </Link>
      ) : (
        <Link href={`/firms/${firmId}/jobs`} className={styles.back}>
          ← {isOffice ? "Jobs" : "Your jobs"}
        </Link>
      )}
      <div className={styles.headerRow}>
        <header className={styles.header}>
          <p className={styles.muted}>
            {JOB_TYPE_LABEL[job.jobType]} · {job.state}
            {job.jobNumber ? ` · Job ${job.jobNumber}` : ""}
          </p>
          <h1 className={styles.title}>{job.address}</h1>
          <p className={styles.muted}>{job.clientName}</p>
        </header>
        {isOffice ? (
          <StatusControl job={job} action={bind(changeStatus)} />
        ) : (
          <span className={styles.badge}>{JOB_STATUS_LABEL[job.status]}</span>
        )}
      </div>

      {message && (
        <Flag kind={message.ok ? "ok" : "error"} role="status">
          {message.text}
        </Flag>
      )}

      {isOffice && flags.length > 0 && (
        <section id="setup" className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Setup checks</h2>
          {flags.map((f) => (
            <Flag key={f.code} kind={f.level === "warning" ? "review" : "info"}>
              {f.message}
            </Flag>
          ))}
        </section>
      )}

      {isOffice && team && (
        <PeopleSection
          assigned={assigned}
          members={team.members}
          assignAction={bind(assignTech)}
          unassignAction={bind(unassignTech)}
        />
      )}

      {(isAssigned || visits.length > 0) && (
        <VisitsSection
          firmId={firmId}
          jobId={jobId}
          visits={visits}
          detailsMissing={detailsMissing}
          canVisit={isAssigned && takesFieldWork(job.status)}
          hasOpenVisitHere={openVisit?.jobId === jobId}
        />
      )}

      {isAsbestosJob(job.jobType) && visits.some((v) => v.checkedOutAt) && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Final report</h2>
          <p className={styles.muted}>Built from the signed daily logs; OneField (AI) drafts the description, anyone on the job can edit it, a reviewer signs it.</p>
          <Link href={`/firms/${firmId}/jobs/${jobId}/report`} className={`${styles.primary} ${f.buttonLink}`}>
            Open the final report
          </Link>
        </section>
      )}

      <DocumentsSection firmId={firmId} documents={documents} />

      <MaterialsSection
        firmId={firmId}
        materials={materials}
        isOffice={isOffice}
        workAreaAction={bind(setWorkAreaAction)}
        addAction={bind(addMaterialAction)}
        confirmAction={bind(confirmMaterialAction)}
        deleteAction={bind(deleteMaterialAction)}
      />

      {isOffice && isAsbestosJob(job.jobType) && (
        <NoticesForm key={`${job.noticesNotNeeded ?? "needed"}|${job.noticesDecidedAt ?? ""}`} job={job} action={bind(saveNotices)} />
      )}

      {firm.role === "admin" && (
        <DeleteJobSection
          materialCount={materials.length}
          documentCount={documents.length}
          techCount={assigned.length}
          visitCount={visits.length}
          action={bind(deleteJobAction)}
          cancelled={job.cancelled}
          complete={job.status === "complete"}
          cancelAction={bind(cancelJobAction)}
          restoreAction={bind(restoreJobAction)}
        />
      )}
    </main>
  );
}
