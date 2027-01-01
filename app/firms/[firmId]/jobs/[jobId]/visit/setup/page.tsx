import { notFound } from "next/navigation";
import { AfterCheckOut } from "@/components/after-check-out";
import { FieldPage } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { KeepOnPhone } from "@/components/keep-on-phone";
import { OutboxProvider } from "@/components/outbox-provider";
import { getJob } from "@/lib/db/jobs";
import { listMaterials } from "@/lib/db/materials";
import { requireFirmRole } from "@/lib/db/memberships";
import { listJobBriefings, listVisitMorningSetup, workAreaChoices } from "@/lib/db/morning-setup";
import { requireUser } from "@/lib/db/session";
import { lastScopesByArea, listJobApprovers, listVisitScopes } from "@/lib/db/visit-scope";
import { getMyOpenVisit } from "@/lib/db/visits";
import { SetupScreens } from "./setup-screens";

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** Morning setup for today's visit: loads everything its screens need (setup-screens.tsx), so they work with no signal too. */
export default async function MorningSetupPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/[jobId]/visit/setup">) {
  const { firmId, jobId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const job = await getJob(firmId, jobId);
  if (!job) notFound();

  const visitHref = `/firms/${firmId}/jobs/${jobId}/visit`;
  const open = await getMyOpenVisit(user.id);
  if (!open || open.jobId !== jobId) {
    return (
      <FieldPage back={{ href: visitHref, label: "Today's visit" }} title="Morning setup">
        <Flag kind="info">Check in at this job first. Morning setup belongs to today&apos;s visit.</Flag>
      </FieldPage>
    );
  }

  const [setups, jobBriefings, scopes, materials, approvers] = await Promise.all([
    listVisitMorningSetup(firmId, open.id),
    listJobBriefings(firmId, jobId),
    listVisitScopes(firmId, open.id),
    listMaterials(firmId, jobId),
    listJobApprovers(firmId, jobId),
  ]);
  const [areaChoices, lastScopes] = await Promise.all([workAreaChoices(firmId, jobId, jobBriefings), lastScopesByArea(firmId, jobId, open.id, jobBriefings)]);
  const rows = materials.map((m) => ({
    id: m.id,
    workArea: m.workArea,
    material: m.material,
    locations: m.locations,
    quantity: m.quantity,
    unit: m.unit,
    source: m.source,
    sourceDetail: m.sourceDetail,
    confirmed: m.confirmed,
  }));

  // Setup's saves can wait on the phone with no signal here (offline step B2).
  return (
    <OutboxProvider userId={user.id}>
      <KeepOnPhone visitId={open.id} />
      <AfterCheckOut firmId={firmId} jobId={jobId} visitId={open.id} />
      <SetupScreens
        firmId={firmId}
        visit={{ id: open.id, jobId }}
        address={job.address}
        visitHref={visitHref}
        query={{ area: one(query.area), step: one(query.step), change: one(query.change) }}
        data={{ setups, scopes, rows }}
        jobBriefings={jobBriefings}
        lastScopes={lastScopes}
        areaChoices={areaChoices}
        approvers={approvers}
      />
    </OutboxProvider>
  );
}
