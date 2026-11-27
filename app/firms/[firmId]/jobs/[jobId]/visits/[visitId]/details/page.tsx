import { notFound } from "next/navigation";
import { FieldPage } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { toDetailsInput } from "@/lib/checks/visit-details";
import { getJob } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { getVisitDetails } from "@/lib/db/visit-details";
import { getVisit } from "@/lib/db/visits";
import { DetailsForm } from "./details-form";

/**
 * End of day, step 2 of 2: visit details (they fill the daily report header).
 * Reached right after check-out, or later to fill in or edit them.
 */
export default async function VisitDetailsPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/[jobId]/visits/[visitId]/details">) {
  const { firmId, jobId, visitId } = await params;
  const { after } = await searchParams;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const [job, visit] = await Promise.all([getJob(firmId, jobId), getVisit(firmId, jobId, visitId)]);
  if (!job || !visit) notFound();

  const visitHref = `/firms/${firmId}/jobs/${jobId}/visits/${visitId}`;
  const justCheckedOut = after === "checkout";
  const frame = {
    back: { href: visitHref, label: "The day" },
    eyebrow: job.address,
    title: "Visit details",
    step: justCheckedOut ? { n: 2, of: 2, label: "Visit details" } : undefined,
  };

  if (visit.userId !== user.id) {
    return (
      <FieldPage {...frame}>
        <Flag kind="info">Only the tech who made this visit fills in its details.</Flag>
      </FieldPage>
    );
  }
  if (!visit.checkedOutAt) {
    return (
      <FieldPage {...frame}>
        <Flag kind="info">Check out first, then fill in the visit details.</Flag>
      </FieldPage>
    );
  }

  const versions = await getVisitDetails(firmId, visitId);
  const latest = versions.at(-1) ?? null;
  return (
    <FieldPage {...frame}>
      {justCheckedOut && <Flag kind="ok">Checked out. Last step: the details for the daily report.</Flag>}
      {latest && !justCheckedOut && <Flag kind="info">Saving again adds a new version; the reviewer sees what you changed and when.</Flag>}
      <DetailsForm
        firmId={firmId}
        visitId={visitId}
        doneHref={`${visitHref}?msg=${latest ? "details-edited" : "day-closed"}`}
        jobAddress={job.address}
        checkedInAt={visit.checkedInAt}
        checkedOutAt={visit.checkedOutAt}
        latest={latest ? { id: latest.id, input: toDetailsInput(latest) } : null}
      />
    </FieldPage>
  );
}
