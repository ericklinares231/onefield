import { notFound, redirect } from "next/navigation";
import { getJob } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { listVisitMorningSetup } from "@/lib/db/morning-setup";
import { requireUser } from "@/lib/db/session";
import { getMyOpenVisit } from "@/lib/db/visits";
import { AddPhotoFlow } from "../add-photo-flow";

/** Add a photo to today's visit. ?where= and ?area= fill in a replacement for a deleted photo. */
export default async function NewPhotoPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/[jobId]/visit/photos/new">) {
  const { firmId, jobId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const job = await getJob(firmId, jobId);
  if (!job) notFound();
  const visitHref = `/firms/${firmId}/jobs/${jobId}/visit`;

  const open = await getMyOpenVisit(user.id);
  if (!open || open.jobId !== jobId || open.firmId !== firmId) redirect(visitHref);

  const setups = await listVisitMorningSetup(firmId, open.id);
  const workAreas = [...new Set(setups.map((s) => s.briefing.workArea))];
  const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : "");
  // A replacement: ?where= and ?area= (or ?area=none: not in a work area) from the deleted photo.
  const area = text(query.area);
  const replacing = typeof query.where === "string";
  const prefill = replacing
    ? { whereOnSite: text(query.where), workArea: area === "none" ? null : workAreas.includes(area) ? area : ("" as const) }
    : null;

  return (
    <AddPhotoFlow
      firmId={firmId}
      visitId={open.id}
      visitHref={visitHref}
      address={job.address}
      workAreas={workAreas}
      prefill={prefill}
    />
  );
}
