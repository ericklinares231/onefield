"use client";
// Morning setup for today's visit, per work area, one step at a time:
// Step 1 of 3 briefing → 2 of 3 today's scope → 3 of 3 pre-work inspection.
// The step comes from what's saved plus this phone's own unsent answers, so a tech who
// leaves comes back to it, and it goes on with no signal (offline step B2): everything
// the screens need is on the page, and moving between them makes no request.
import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { FieldPage } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { NoSignalBanner } from "@/components/no-signal-banner";
import { SetupStepsBar } from "@/components/setup-steps-bar";
import { WaitingPanel } from "@/components/waiting-panel";
import { checkPressure, formatReading } from "@/lib/checks/pressure";
import { jobHasList, sameArea } from "@/lib/checks/scope";
import { latestBriefingFor, type SetupData } from "@/lib/checks/setup-records";
import { currentStep, STEP_LABEL, stepNumber } from "@/lib/checks/setup-steps";
import type { BriefingRecord } from "@/lib/db/morning-setup";
import { useSetupData } from "@/lib/db/use-setup-data";
import type { ScopeRecord } from "@/lib/db/visit-scope";
import { AreaDone } from "./area-done";
import { BriefingForm } from "./briefing-form";
import { InspectionForm } from "./inspection-form";
import { RecheckForm } from "./recheck-form";
import { ScopeChangeForm } from "./scope-change-form";
import { ScopeEntryForm } from "./scope-entry-form";
import { ScopeForm } from "./scope-form";
import { WorkAreaPicker } from "./work-area-picker";

/** What the tech is reminded of on "Fix and check again": the inspection's reason, then the last attempt worked out. */
function lastAttempt(inspection: { notAuthorizedReason: string | null; rechecks: { reading: number | null; workAuthorized: boolean }[] }): string | null {
  const last = inspection.rechecks.at(-1);
  if (!last) return inspection.notAuthorizedReason;
  const reading = last.reading === null ? null : checkPressure({ reading: last.reading });
  const words = reading && reading.status === "fail" ? `Last re-check: ${formatReading(reading.reading)} still fails.` : "Last re-check: work still stopped.";
  return inspection.notAuthorizedReason ? `${inspection.notAuthorizedReason} ${words}` : words;
}

export type SetupQuery = { area: string; step: string; change: string };

const noSubscribe = () => () => {};

/** ?area, ?step and ?change. The kept copy was made without them, so they're read once the page has started. */
function useQuery(loaded: SetupQuery): SetupQuery {
  const params = useSearchParams();
  const started = useSyncExternalStore(noSubscribe, () => true, () => false);
  return started ? { area: params.get("area") ?? "", step: params.get("step") ?? "", change: params.get("change") ?? "" } : loaded;
}

export function SetupScreens(props: {
  firmId: string;
  visit: { id: string; jobId: string };
  address: string;
  visitHref: string;
  query: SetupQuery;
  data: SetupData;
  /** Every briefing on the job, and the last scope of each work area from earlier visits. */
  jobBriefings: BriefingRecord[];
  lastScopes: { workArea: string; scope: ScopeRecord }[];
  areaChoices: string[];
  approvers: string[];
}) {
  const { firmId, visit, visitHref, address, jobBriefings } = props;
  const query = useQuery(props.query);
  const { setups, scopes, rows, waiting } = useSetupData(props.data, visit, jobBriefings);
  const isWaiting = (ids: (string | undefined)[]) => ids.some((id) => id !== undefined && waiting.has(id));
  const nameOf = (id: string) => rows.find((r) => r.id === id)?.material;
  const back = { href: visitHref, label: "Today's visit" };
  const area = query.area.trim().slice(0, 120);

  if (!area) {
    const done = setups.map((s) => {
      const scope = scopes.find((x) => x.briefingId === s.briefing.id);
      return {
        workArea: s.briefing.workArea,
        progress: { briefing: true, scope: !!scope, inspection: !!s.inspection },
        work: s.work,
        notSent: isWaiting([s.briefing.id, scope?.id, ...(scope?.changes.map((c) => c.id) ?? []), s.inspection?.id, ...(s.inspection?.rechecks.map((r) => r.id) ?? [])]),
      };
    });
    return (
      <FieldPage back={back} eyebrow={address} title="Morning setup">
        <NoSignalBanner />
        <WaitingPanel nameOf={nameOf} />
        <WorkAreaPicker choices={props.areaChoices} areas={done} visitId={visit.id} />
      </FieldPage>
    );
  }

  const setup = setups.find((s) => sameArea(s.briefing.workArea, area)) ?? null;
  const scope = setup ? (scopes.find((s) => s.briefingId === setup.briefing.id) ?? null) : null;
  const progress = { briefing: !!setup, scope: !!scope, inspection: !!setup?.inspection };
  const step = currentStep(progress, query.step || undefined);
  const title = setup?.briefing.workArea ?? area;
  const areaHref = `?area=${encodeURIComponent(title)}`;
  const frame = (s: "briefing" | "scope" | "inspection") => ({ n: stepNumber(s), of: 3, label: STEP_LABEL[s] });
  // No signal, and anything the server turned down: on every step, above the form.
  const status = (
    <>
      <NoSignalBanner />
      <WaitingPanel onlyNotSaved nameOf={nameOf} />
    </>
  );
  const { inspection } = setup ?? { inspection: null };
  const notSent = {
    briefing: isWaiting([setup?.briefing.id]),
    scope: isWaiting([scope?.id, ...(scope?.changes.map((c) => c.id) ?? [])]),
    inspection: isWaiting([inspection?.id, ...(inspection?.rechecks.map((r) => r.id) ?? [])]),
  };
  // Every part of this work area's setup, tappable (not one by one).
  const parts = (current: string) =>
    setup ? <SetupStepsBar workArea={setup.briefing.workArea} progress={progress} work={setup.work} current={current} folded={current !== "done"} waiting={notSent} /> : null;

  // A scope change for one item in today's scope.
  const changeItem = setup && scope ? scope.items.find((i) => i.id === query.change) : undefined;
  if (setup && scope && changeItem) {
    return (
      <FieldPage key={changeItem.id} back={{ href: areaHref, label: title }} eyebrow="Scope change" title={title}>
        {status}
        <ScopeChangeForm
          firmId={firmId}
          visitId={visit.id}
          workArea={setup.briefing.workArea}
          item={changeItem}
          change={scope.changes.find((c) => c.scopeItemId === changeItem.id) ?? null}
          notSent={isWaiting([scope.changes.find((c) => c.scopeItemId === changeItem.id)?.id])}
          rows={rows}
          approvers={props.approvers}
          next={progress.inspection ? areaHref : `${areaHref}&step=inspection`}
        />
      </FieldPage>
    );
  }

  if (step === "briefing" || !setup) {
    const previous = latestBriefingFor(jobBriefings, area, visit.id);
    const names = [...new Set(jobBriefings.map((b) => b.answers.supervisorName.trim()))];
    return (
      <FieldPage back={back} eyebrow={address} title={title} step={frame("briefing")}>
        {status}
        <BriefingForm
          key={area}
          firmId={firmId}
          visitId={visit.id}
          workArea={area}
          previous={previous ? { id: previous.id, at: previous.at, answers: previous.answers } : null}
          supervisorNames={names}
          laterHref={`${visitHref}/setup`}
        />
      </FieldPage>
    );
  }

  if (step === "scope") {
    const carried = scope ? null : (props.lastScopes.find((s) => sameArea(s.workArea, setup.briefing.workArea))?.scope ?? null);
    const common = {
      firmId,
      visitId: visit.id,
      briefingId: setup.briefing.id,
      workArea: setup.briefing.workArea,
      rows,
      existing: scope,
      notSent: waiting,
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
      <FieldPage key={`scope-${scope?.id ?? setup.briefing.id}`} back={back} eyebrow={address} title={title} step={frame("scope")}>
        {status}
        {parts("scope")}
        {jobHasList(rows) ? <ScopeForm {...common} /> : <ScopeEntryForm {...common} />}
      </FieldPage>
    );
  }

  // "Fix and check again" after work was stopped or not authorized yet.
  if (setup.inspection && setup.work && !setup.work.authorized && query.step === "recheck") {
    return (
      <FieldPage back={{ href: areaHref, label: title }} eyebrow="Fix and check again" title={title}>
        {status}
        {parts("recheck")}
        <RecheckForm
          firmId={firmId}
          visitId={visit.id}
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
      <FieldPage key={`inspection-${setup.briefing.id}`} back={back} eyebrow={address} title={title} step={frame("inspection")}>
        {status}
        {parts("inspection")}
        {!scope && <Flag kind="info">Scope not entered yet. Add it anytime.</Flag>}
        <InspectionForm firmId={firmId} visitId={visit.id} briefingId={setup.briefing.id} workArea={setup.briefing.workArea} briefing={setup.briefing.answers} laterHref={visitHref} />
      </FieldPage>
    );
  }

  const authorizedBy = inspection?.workAuthorized ? inspection.id : inspection?.rechecks.find((r) => r.workAuthorized)?.id;
  return (
    <FieldPage back={back} eyebrow={address} title={title}>
      <NoSignalBanner />
      <WaitingPanel nameOf={nameOf} />
      {parts("done")}
      <AreaDone
        setup={setup}
        scope={scope}
        rows={rows}
        areaHref={areaHref}
        visitHref={visitHref}
        notSent={waiting}
        waiting={{ any: notSent.briefing || notSent.scope || notSent.inspection, authorized: isWaiting([authorizedBy]) }}
      />
    </FieldPage>
  );
}
