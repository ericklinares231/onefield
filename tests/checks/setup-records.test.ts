// Offline step B2: morning setup on the phone counts its own unsent answers, by the
// server's rules: never a pass the server would refuse, nothing twice.
import { describe, expect, it } from "vitest";
import { latestBriefingFor, NOT_SENT, type SetupData, withPhoneAnswers } from "@/lib/checks/setup-records";
import { setupDetails } from "@/lib/checks/setup-details";
import { itemsFor } from "@/lib/checklists/pre-work";
import type { BriefingAnswers } from "@/lib/checks/briefing";
import type { BriefingRecord } from "@/lib/db/morning-setup";
import type { SetupRequest } from "@/lib/db/outbox";

const VISIT = { id: "visit-1", jobId: "job-1" };
const EMPTY: SetupData = { setups: [], scopes: [], rows: [] };
const answers: BriefingAnswers = {
  supervisorName: "Test Supervisor", containment: "full", decon: "three_stage", deconOther: null, negativeAirCount: 1,
  exhaust: "exterior", exhaustOther: null, respirator: "half_mask_hepa", fullBodySuits: true, personalSamplesRequested: false,
};
const live = { visitId: VISIT.id, tappedAt: "2027-01-01T12:00:00.000Z", enteredLater: null };
const briefing = (o: Partial<Extract<SetupRequest, { type: "save-briefing" }>> = {}): SetupRequest => ({ type: "save-briefing", briefingId: "b1", workArea: "Kitchen", answers, carriedFrom: null, confirmations: null, ...live, ...o });
const scope = (items: string[], newMaterials: { id: string }[] = []): SetupRequest => ({
  type: "save-scope", scopeId: "s1", briefingId: "b1", noRemoval: false, carriedFrom: null, ...live,
  newMaterials: newMaterials.map((m) => ({ id: m.id, material: "Floor tile", location: "Kitchen floor", quantity: "150", unit: "SF", asbestosContent: null, category: null, source: "Supervisor briefing" })),
  items: items.map((id) => ({ id, materialId: newMaterials[0]?.id ?? "m1", typedMaterial: null, typedLocation: null, removalMethod: "other", removalOther: "By hand" })),
});
const inspection = (typed: string | null, workAuthorized: boolean, workers = "3"): SetupRequest => ({
  type: "save-inspection", inspectionId: "i1", briefingId: "b1", ...live, manometer: typed === null ? { none: true } : { typed },
  crew: { licensed: true, workers }, items: [], workAuthorized, notAuthorizedReason: null,
});
const recheck = (typed: string | null, workAuthorized: boolean, recheckId = "r1"): SetupRequest => ({ type: "save-recheck", recheckId, inspectionId: "i1", ...live, cause: "Hose off", fix: "Hose taped", typed, workAuthorized });
const unsent = (r: SetupRequest[]) => r.map((request) => ({ request, savedAt: NOT_SENT }));
const run = (...r: SetupRequest[]) => withPhoneAnswers(EMPTY, unsent(r), VISIT, []);

describe("this phone's answers on top of the page", () => {
  it("briefing, scope and inspection build on each other; none has a saved time", () => {
    const d = run(briefing(), scope(["x1"]), inspection("-0.022", true));
    expect(d.setups).toHaveLength(1);
    expect(d.setups[0].briefing.savedAt).toBe(NOT_SENT);
    expect(d.scopes[0]).toMatchObject({ briefingId: "b1", savedAt: NOT_SENT });
    expect(d.setups[0].work).toEqual({ authorized: true, at: live.tappedAt, byRecheck: false });
  });
  it("-0.020 passes; a failing reading or no manometer stops work, with the reason", () => {
    expect(run(briefing(), inspection("-0.020", true)).setups[0].work?.authorized).toBe(true);
    const fail = run(briefing(), inspection("-0.012", false)).setups[0];
    expect(fail.work).toEqual({ authorized: false, stop: "fail" });
    expect(fail.inspection?.notAuthorizedReason).toContain("does not meet -0.020");
    expect(run(briefing(), inspection(null, false)).setups[0].work).toEqual({ authorized: false, stop: "no-manometer" });
  });
  it("never shows an authorization the server would refuse", () => {
    expect(run(briefing(), inspection("-0.012", true)).setups[0].inspection).toBeNull();
    expect(run(briefing(), inspection(null, true)).setups[0].inspection).toBeNull();
    expect(run(briefing(), inspection("abc", true)).setups[0].inspection).toBeNull();
    const d = run(briefing(), inspection("-0.012", false), recheck("-0.010", true));
    expect(d.setups[0].work).toEqual({ authorized: false, stop: "fail" });
  });
  it("no containment: work can be authorized without a reading", () => {
    const none = { ...answers, containment: "none", decon: null, negativeAirCount: null, exhaust: null } as BriefingAnswers;
    expect(run(briefing({ answers: none }), inspection(null, true)).setups[0].work?.authorized).toBe(true);
  });
  it("a passing re-check authorizes; one after that is left out", () => {
    const d = run(briefing(), inspection("-0.012", false), recheck("-0.025", true), recheck("-0.030", true, "r2"));
    expect(d.setups[0].work).toMatchObject({ authorized: true, byRecheck: true });
    expect(d.setups[0].inspection?.rechecks).toHaveLength(1);
  });
  it("an answer already on the page isn't added again, and one for the same work area isn't either", () => {
    const d = run(briefing(), scope(["x1"]), inspection("-0.022", true));
    const again = withPhoneAnswers(d, unsent([briefing(), scope(["x1"]), inspection("-0.022", true), briefing({ briefingId: "b2", workArea: " kitchen " })]), VISIT, []);
    expect(again).toEqual(d);
  });
  it("adding to today's scope later adds only the new items; a site row joins the list unconfirmed", () => {
    const d = run(briefing(), scope(["x1"], [{ id: "n1" }]), scope(["x1", "x2"], [{ id: "n1" }]));
    expect(d.scopes[0].items.map((i) => i.id)).toEqual(["x1", "x2"]);
    expect(d.rows).toEqual([expect.objectContaining({ id: "n1", quantity: 150, unit: "SF", source: "tech_entered", confirmed: false })]);
  });
  it("without its briefing, or for another visit, nothing is shown; the page's own data isn't changed", () => {
    expect(run(scope(["x1"]), inspection("-0.022", true), recheck("-0.022", true))).toEqual(EMPTY);
    expect(run(briefing({ visitId: "visit-2" }))).toEqual(EMPTY);
    expect(EMPTY.setups).toHaveLength(0);
  });
  it("an entered-later answer keeps its time and reason", () => {
    const b = run(briefing({ enteredLater: { at: "2027-01-01T11:00:00.000Z", reason: "No signal" } })).setups[0].briefing;
    expect(b).toMatchObject({ at: "2027-01-01T11:00:00.000Z", enteredLater: true, laterReason: "No signal" });
  });
  it("one the server confirmed since the page was loaded has its saved time", () => {
    const savedAt = "2027-01-01T12:00:05.000Z";
    expect(withPhoneAnswers(EMPTY, [{ request: briefing(), savedAt }], VISIT, []).setups[0].briefing.savedAt).toBe(savedAt);
  });
  it("a turned-down answer can be read back in full", () => {
    const items = [{ item: itemsFor(answers)[0], result: "problem" as const, note: "Torn at the seam" }];
    const lines = setupDetails({ ...inspection("-0.030", true), items } as SetupRequest).join("\n");
    expect(lines).toContain("3 workers");
    expect(lines).toContain("-0.030");
    expect(lines).toContain("Torn at the seam");
    expect(setupDetails(scope(["x1"]), () => "Floor tile")).toEqual(["Floor tile: By hand"]);
    expect(setupDetails(briefing()).join("\n")).toContain("Test Supervisor");
  });
  it("a new day starts from the latest briefing of another visit", () => {
    const old = (id: string, visitId: string, at: string) => ({ ...run(briefing()).setups[0].briefing, id, visitId, at }) as BriefingRecord;
    const list = [old("a", "v0", "2026-12-30T12:00:00Z"), old("b", "v1", "2026-12-31T12:00:00Z"), old("c", VISIT.id, "2027-01-01T12:00:00Z")];
    expect(latestBriefingFor(list, "KITCHEN ", VISIT.id)?.id).toBe("b");
  });
});
