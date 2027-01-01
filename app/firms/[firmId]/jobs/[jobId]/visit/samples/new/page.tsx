import { notFound, redirect } from "next/navigation";
import { getJob } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { listVisitMorningSetup } from "@/lib/db/morning-setup";
import { listClearanceAreas, listSampleTypes } from "@/lib/db/samples";
import { requireUser } from "@/lib/db/session";
import { getMyOpenVisit } from "@/lib/db/visits";
import { listJobWorkers } from "@/lib/db/workers";
import { OutboxProvider } from "@/components/outbox-provider";
import { AfterCheckOut } from "@/components/after-check-out";
import { KeepOnPhone } from "@/components/keep-on-phone";
import { StartSampleFlow } from "../start-sample-flow";

/** Start a sample on today's visit (the tech checked in on this job). */
export default async function NewSamplePage({ params }: PageProps<"/firms/[firmId]/jobs/[jobId]/visit/samples/new">) {
  const { firmId, jobId } = await params;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const job = await getJob(firmId, jobId);
  if (!job) notFound();
  const visitHref = `/firms/${firmId}/jobs/${jobId}/visit`;

  const open = await getMyOpenVisit(user.id);
  if (!open || open.jobId !== jobId || open.firmId !== firmId) redirect(visitHref);

  const [types, setups, sizes, workers] = await Promise.all([
    listSampleTypes(firmId),
    listVisitMorningSetup(firmId, open.id),
    listClearanceAreas(firmId, open.id),
    listJobWorkers(firmId, jobId),
  ]);
  const workAreas = [...new Set(setups.map((s) => s.briefing.workArea))];

  // Start pump can wait on the phone with no signal here (offline step A).
  return (
    <OutboxProvider userId={user.id}>
    <KeepOnPhone visitId={open.id} />
    <AfterCheckOut firmId={firmId} jobId={jobId} visitId={open.id} />
    <StartSampleFlow
      firmId={firmId}
      visitId={open.id}
      visitHref={visitHref}
      types={types}
      workAreas={workAreas}
      sizes={Object.fromEntries(sizes)}
      workers={workers}
    />
    </OutboxProvider>
  );
}
