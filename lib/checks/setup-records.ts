// Morning setup as the phone shows it: what the server has, plus this phone's answers the
// loaded page doesn't have yet (still waiting to send, or saved since it was loaded).
// Lets a tech go on from briefing to scope to inspection with no signal (offline step B2).
// Pure: the same rules as the server's saves, which check everything again on arrival.
import type { SetupRequest } from "@/lib/db/outbox";
import type { BriefingRecord, InspectionRecord, MorningSetup } from "@/lib/db/morning-setup";
import type { ScopeRecord } from "@/lib/db/visit-scope";
import type { EnteredLater } from "@/lib/db/field-save-types";
import { readWorkerCount } from "./crew";
import { type ManometerAnswer, readTypedManometer } from "./pressure";
import { readQuantity } from "./quantity";
import { type ListRow, sameArea } from "./scope";
import { pressureStop, pressureStopReason, type RecheckRecord, workStatus } from "./work-status";

/** The saved time of an answer still waiting to send: shown as "not sent yet". */
export const NOT_SENT = "";

/** An answer given on this phone, with when the server confirmed it (NOT_SENT while it waits). */
export type PhoneAnswer = { request: SetupRequest; savedAt: string };

export type SetupData = { setups: MorningSetup[]; scopes: ScopeRecord[]; rows: ListRow[] };

/** The latest earlier briefing for this work area on another visit: the one a new briefing starts from. */
export function latestBriefingFor(briefings: BriefingRecord[], workArea: string, visitId: string): BriefingRecord | null {
  const matches = briefings.filter((b) => sameArea(b.workArea, workArea) && b.visitId !== visitId);
  return matches.length === 0 ? null : matches.reduce((a, b) => (Date.parse(b.at) > Date.parse(a.at) ? b : a));
}

const when = (r: { tappedAt: string; enteredLater: EnteredLater | null }, savedAt: string) => ({
  at: r.enteredLater?.at ?? r.tappedAt,
  savedAt,
  enteredLater: r.enteredLater !== null,
  laterReason: r.enteredLater?.reason ?? null,
});

function techRow(workArea: string, m: { id: string; material: string; location: string; quantity: string | null; unit: ListRow["unit"]; detail: string }): ListRow {
  const q = readQuantity(m.quantity, m.unit);
  return {
    id: m.id,
    workArea,
    material: m.material.trim(),
    locations: m.location.trim(),
    quantity: q.ok ? q.quantity : null,
    unit: q.ok ? q.unit : null,
    source: "tech_entered",
    sourceDetail: m.detail,
    confirmed: false,
  };
}

/**
 * Adds this phone's answers, oldest first. One already on the page (same id), or whose
 * briefing, scope or inspection isn't there, is left out. `briefings`: the job's earlier ones.
 */
export function withPhoneAnswers(data: SetupData, answers: PhoneAnswer[], visit: { id: string; jobId: string }, briefings: BriefingRecord[]): SetupData {
  const setups = [...data.setups];
  const scopes = [...data.scopes];
  const rows = [...data.rows];
  const addRow = (row: ListRow) => {
    if (!rows.some((x) => x.id === row.id)) rows.push(row);
  };

  for (const { request: r, savedAt } of answers) {
    if (r.visitId !== visit.id) continue;
    switch (r.type) {
      case "save-briefing": {
        if (setups.some((s) => s.briefing.id === r.briefingId || sameArea(s.briefing.workArea, r.workArea))) break;
        setups.push({
          briefing: { id: r.briefingId, jobId: visit.jobId, visitId: visit.id, workArea: r.workArea.trim(), answers: r.answers, carriedFrom: r.carriedFrom, ...when(r, savedAt) },
          previous: briefings.find((b) => b.id === r.carriedFrom) ?? null,
          inspection: null,
          work: null,
        });
        break;
      }
      case "save-scope": {
        const setup = setups.find((s) => s.briefing.id === r.briefingId);
        if (!setup) break;
        const at = scopes.findIndex((s) => s.briefingId === r.briefingId);
        const old = scopes[at];
        if (old && old.id !== r.scopeId) break;
        for (const m of r.newMaterials) addRow(techRow(setup.briefing.workArea, { ...m, detail: m.source }));
        const items = r.items.filter((i) => !old?.items.some((x) => x.id === i.id)).map((i) => ({ ...i, scopeId: r.scopeId, ...when(r, savedAt) }));
        if (old) scopes[at] = { ...old, items: [...old.items, ...items] };
        else scopes.push({ id: r.scopeId, briefingId: r.briefingId, visitId: visit.id, noRemoval: r.noRemoval, carriedFrom: r.carriedFrom, items, changes: [], ...when(r, savedAt) });
        break;
      }
      case "save-scope-change": {
        const at = scopes.findIndex((s) => s.items.some((i) => i.id === r.scopeItemId));
        const scope = scopes[at];
        const setup = scope && setups.find((s) => s.briefing.id === scope.briefingId);
        if (!scope || !setup || scope.changes.some((c) => c.scopeItemId === r.scopeItemId)) break;
        const { material, location, approvedBy, basis, basisNote } = r;
        scopes[at] = { ...scope, changes: [...scope.changes, { id: r.changeId, scopeItemId: r.scopeItemId, material, location, approvedBy, basis, basisNote, addedMaterialId: r.materialRowId, ...when(r, savedAt) }] };
        addRow(techRow(setup.briefing.workArea, { id: r.materialRowId, material, location, quantity: r.quantity, unit: r.unit, detail: `Scope change, approved by ${approvedBy.trim()}` }));
        break;
      }
      case "save-inspection": {
        const at = setups.findIndex((s) => s.briefing.id === r.briefingId);
        const setup = setups[at];
        if (!setup || setup.inspection) break;
        const containment = setup.briefing.answers.containment;
        const typed = "typed" in r.manometer ? readTypedManometer(r.manometer.typed) : null;
        const workers = readWorkerCount(r.crew.workers);
        // An answer the server would turn down is never shown as done.
        if ((typed && !typed.ok) || !workers.ok) break;
        const manometer: ManometerAnswer = typed?.ok ? { reading: typed.reading } : { noManometer: true };
        const stop = pressureStop(manometer, containment);
        if (stop && r.workAuthorized) break;
        const note = (r.notAuthorizedReason ?? "").trim();
        const inspection: InspectionRecord = {
          id: r.inspectionId,
          briefingId: r.briefingId,
          manometer,
          workAuthorized: r.workAuthorized,
          notAuthorizedReason: r.workAuthorized ? null : [stop ? pressureStopReason(manometer) : "", note].filter(Boolean).join(" "),
          crew: { licensed: r.crew.licensed, workers: workers.workers },
          items: r.items,
          rechecks: [],
          ...when(r, savedAt),
        };
        setups[at] = { ...setup, inspection, work: workStatus(inspection, [], containment) };
        break;
      }
      case "save-recheck": {
        const at = setups.findIndex((s) => s.inspection?.id === r.inspectionId);
        const setup = setups[at];
        if (!setup?.inspection || setup.work?.authorized || setup.inspection.rechecks.some((x) => x.id === r.recheckId)) break;
        const containment = setup.briefing.answers.containment;
        const typed = r.typed === null ? null : readTypedManometer(r.typed);
        if (containment === "none" ? typed !== null : !typed?.ok) break;
        const reading = typed?.ok ? typed.reading : null;
        if (r.workAuthorized && reading !== null && pressureStop({ reading }, containment)) break;
        const recheck: RecheckRecord = { id: r.recheckId, cause: r.cause.trim(), fix: r.fix.trim(), reading, workAuthorized: r.workAuthorized, ...when(r, savedAt) };
        const inspection = { ...setup.inspection, rechecks: [...setup.inspection.rechecks, recheck] };
        setups[at] = { ...setup, inspection, work: workStatus(inspection, inspection.rechecks, containment) };
        break;
      }
    }
  }
  return { setups, scopes, rows };
}
