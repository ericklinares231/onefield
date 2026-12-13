import { notFound } from "next/navigation";
import { FieldPage } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { checkPressure, formatReading } from "@/lib/checks/pressure";
import { jobHasList, type ListRow } from "@/lib/checks/scope";
import { currentStep, STEP_LABEL, stepNumber } from "@/lib/checks/setup-steps";
import { getJob } from "@/lib/db/jobs";
import { listMaterials } from "@/lib/db/materials";
import { requireFirmRole } from "@/lib/db/memberships";
import { latestBriefingFor, listJobBriefings, listVisitMorningSetup, sameWorkArea, workAreaChoices } from "@/lib/db/morning-setup";
import { requireUser } from "@/lib/db/session";
import { latestScopeFor, listJobApprovers, listVisitScopes } from "@/lib/db/visit-scope";
import { getMyOpenVisit } from "@/lib/db/visits";
import { AreaDone } from "./area-done";
import { BriefingForm } from "./briefing-form";
import { InspectionForm } from "./inspection-form";
import { RecheckForm } from "./recheck-form";
import { ScopeChangeForm } from "./scope-change-form";
import { ScopeEntryForm } from "./scope-entry-form";
import { ScopeForm } from "./scope-form";
import { WorkAreaPicker } from "./work-area-picker";
import { SetupStepsBar } from "@/components/setup-steps-bar";

/** What the tech is reminded of on "Fix and check again": the inspection's reason, then the last attempt worked out. */
function lastAttempt(inspection: { notAuthorizedReason: string | null; rechecks: { reading: number | null; workAuthorized: boolean }[] }): string | null {
  const last = inspection.rechecks.at(-1);
  if (!last) return inspection.notAuthorizedReason;
  const reading = last.reading === null ? null : checkPressure({ reading: last.reading });
  const words = reading && reading.status === "fail" ? `Last re-check: ${formatReading(reading.reading)} still fails.` : "Last re-check: work still stopped.";
  return inspection.notAuthorizedReason ? `${inspection.notAuthorizedReason} ${words}` : words;
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/**
 * Morning setup for today's visit, per work area, one step at a time:
 * Step 1 of 3 briefing → 2 of 3 today's scope → 3 of 3 pre-work inspection.
 * The step comes from what's saved, so a tech who leaves comes back to it.
 */
export default async function MorningSetupPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/[jobId]/visit/setup">) {
  const { firmId, jobId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const job = await getJob(firmId, jobId);
  if (!job) notFound();

  const visitHref = `/firms/${firmId}/jobs/${jobId}/visit`;
  const back = { href: visitHref, label: "Today's visit" };
  const open = await getMyOpenVisit(user.id);
  if (!open || open.jobId !== jobId) {
    return (
      <FieldPage back={back} title="Morning setup">
        <Flag kind="info">Check in at this job first. Morning setup belongs to today&apos;s visit.</Flag>
      </FieldPage>
    );
  }

  const [setups, jobBriefings, scopes, materials] = await Promise.all([
    listVisitMorningSetup(firmId, open.id),
    listJobBriefings(firmId, jobId),
    listVisitScopes(firmId, open.id),
    listMaterials(firmId, jobId),
  ]);
  const area = (one(query.area) ?? "").trim().slice(0, 120);

  if (!area) {
    const choices = await workAreaChoices(firmId, jobId, jobBriefings);
    const done = setups.map((s) => {
      const scope = scopes.find((x) => x.briefingId === s.briefing.id);
      return { workArea: s.briefing.workArea, progress: { briefing: true, scope: !!scope, inspection: !!s.inspection }, work: s.work };
    });
    return (
      <FieldPage back={back} eyebrow={job.address} title="Morning setup">
        <WorkAreaPicker choices={choices} areas={done} visitId={open.id} />
      </FieldPage>
    );
  }

  const setup = setups.find((s) => sameWorkArea(s.briefing.workArea, area)) ?? null;
  const scope = setup ? (scopes.find((s) => s.briefingId === setup.briefing.id) ?? null) : null;
  const progress = { briefing: !!setup, scope: !!scope, inspection: !!setup?.inspection };
  const step = currentStep(progress, one(query.step));
  const areaHref = `?area=${encodeURIComponent(setup?.briefing.workArea ?? area)}`;
  const rows: ListRow[] = materials.map((m) => ({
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
  const frame = (s: "briefing" | "scope" | "inspection") => ({ n: stepNumber(s), of: 3, label: STEP_LABEL[s] });
  const title = setup?.briefing.workArea ?? area;
  // Every part of this work area's setup, tappable (not one by one).
  const parts = (current: string) =>
    setup ? <SetupStepsBar workArea={setup.briefing.workArea} progress={progress} work={setup.work} current={current} folded={current !== "done"} /> : null;

  // A scope change for one item in today's scope.
  const changeItem = setup && scope ? scope.items.find((i) => i.id === one(query.change)) : undefined;
  if (setup && scope && changeItem) {
    return (
      <FieldPage back={{ href: areaHref, label: title }} eyebrow="Scope change" title={title}>
        <ScopeChangeForm
          firmId={firmId}
          visitId={open.id}
          workArea={setup.briefing.workArea}
          item={changeItem}
          change={scope.changes.find((c) => c.scopeItemId === changeItem.id) ?? null}
          rows={rows}
          approvers={await listJobApprovers(firmId, jobId)}
          next={progress.inspection ? areaHref : `${areaHref}&step=inspection`}
        />
      </FieldPage>
    );
  }

  if (step === "briefing" || !setup) {
    const previous = latestBriefingFor(jobBriefings, area, open.id);
    const names = [...new Set(jobBriefings.map((b) => b.answers.supervisorName.trim()))];
    return (
      <FieldPage back={back} eyebrow={job.address} title={title} step={frame("briefing")}>
        <BriefingForm
          key={area}
          firmId={firmId}
          visitId={open.id}
          workArea={area}
          previous={previous ? { id: previous.id, at: previous.at, answers: previous.answers } : null}
          supervisorNames={names}
          laterHref={`${visitHref}/setup`}
        />
      </FieldPage>
    );
  }

  if (step === "scope") {
    const carried = scope ? null : await latestScopeFor(firmId, jobId, setup.briefing.workArea, open.id, jobBriefings);
    const common = {
      firmId,
      visitId: open.id,
      briefingId: setup.briefing.id,
      workArea: setup.briefing.workArea,
      rows,
      existing: scope,
      carried: carried
        ? {
            id: carried.id,
            at: carried.at,
            items: carried.items.map((i) => ({ ...i, addedMaterialId: carried.changes.find((c) => c.scopeItemId === i.id)?.addedMaterialId ?? null })),
          }
        : null,
      skipHref: progress.inspection ? areaHref : `${areaHref}&step=inspection`,
      areaHref,
    };
    return (
      <FieldPage back={back} eyebrow={job.address} title={title} step={frame("scope")}>
        {parts("scope")}
        {jobHasList(rows) ? <ScopeForm {...common} /> : <ScopeEntryForm {...common} />}
      </FieldPage>
    );
  }

  // "Fix and check again" after work was stopped or not authorized yet.
  if (setup.inspection && setup.work && !setup.work.authorized && one(query.step) === "recheck") {
    return (
      <FieldPage back={{ href: areaHref, label: title }} eyebrow="Fix and check again" title={title}>
        {parts("recheck")}
        <RecheckForm
          firmId={firmId}
          visitId={open.id}
          inspectionId={setup.inspection.id}
          workArea={setup.briefing.workArea}
          hasContainment={setup.briefing.answers.containment !== "none"}
          reason={lastAttempt(setup.inspection)}
          doneHref={areaHref}
        />
      </FieldPage>
    );
  }

  if (step === "inspection") {
    return (
      <FieldPage back={back} eyebrow={job.address} title={title} step={frame("inspection")}>
        {parts("inspection")}
        {!scope && <Flag kind="info">Today&apos;s scope isn&apos;t entered yet. You can add it after the inspection.</Flag>}
        <InspectionForm firmId={firmId} visitId={open.id} briefingId={setup.briefing.id} workArea={setup.briefing.workArea} briefing={setup.briefing.answers} laterHref={visitHref} />
      </FieldPage>
    );
  }

  return (
    <FieldPage back={back} eyebrow={job.address} title={title}>
      {parts("done")}
      <AreaDone setup={setup} scope={scope} rows={rows} areaHref={areaHref} visitHref={visitHref} />
    </FieldPage>
  );
}
