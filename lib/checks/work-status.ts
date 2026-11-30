// Whether work is authorized in a work area (IH, 2026-11-28; owner 2026-11-29):
// with containment, only on a passing manometer reading. A failing reading or
// "no manometer on site" stops work until a re-check passes. Without
// containment no reading is asked. The database enforces the same rule
// (migration 20261129000021).

import type { Containment } from "./briefing";
import { checkPressure, formatReading, type ManometerAnswer } from "./pressure";

/** Why the manometer stops work, or null when it doesn't (passing, or no containment). */
export function pressureStop(manometer: ManometerAnswer, containment: Containment): "fail" | "no-manometer" | null {
  if (containment === "none") return null;
  const p = checkPressure(manometer);
  return p.status === "pass" ? null : p.status;
}

/** The plain words saved as the reason work is stopped (then the tech's own note, if any). */
export function pressureStopReason(manometer: ManometerAnswer): string {
  const p = checkPressure(manometer);
  if (p.status === "no-manometer") return "Work stopped: no manometer on site, so containment pressure can't be checked.";
  if (p.status === "fail") return `Work stopped: manometer ${formatReading(p.reading)} does not meet -0.020 in. w.c.`;
  throw new Error("pressureStopReason called on a passing reading");
}

export type RecheckRecord = {
  id: string;
  at: string;
  savedAt: string;
  enteredLater: boolean;
  laterReason: string | null;
  cause: string;
  fix: string;
  /** Null when the work area has no containment. */
  reading: number | null;
  workAuthorized: boolean;
};

export type WorkStatus =
  | { authorized: true; at: string; byRecheck: boolean }
  | { authorized: false; stop: "fail" | "no-manometer" | "other" };

/** Where work stands after the inspection and any re-checks (newest last). */
export function workStatus(
  inspection: { at: string; manometer: ManometerAnswer; workAuthorized: boolean },
  rechecks: RecheckRecord[],
  containment: Containment,
): WorkStatus {
  if (inspection.workAuthorized) return { authorized: true, at: inspection.at, byRecheck: false };
  const ok = rechecks.find((r) => r.workAuthorized);
  if (ok) return { authorized: true, at: ok.at, byRecheck: true };
  const last = rechecks.at(-1);
  if (last) {
    if (containment === "none" || last.reading === null) return { authorized: false, stop: "other" };
    return { authorized: false, stop: checkPressure({ reading: last.reading }).status === "pass" ? "other" : "fail" };
  }
  return { authorized: false, stop: pressureStop(inspection.manometer, containment) ?? "other" };
}

/** The headline on the visit screen and the finish screen when work isn't authorized. */
export function stoppedText(workArea: string, status: Extract<WorkStatus, { authorized: false }>): string {
  if (status.stop === "fail") return `${workArea}: work stopped. Containment pressure is failing.`;
  if (status.stop === "no-manometer") return `${workArea}: work stopped. No manometer on site to check containment pressure.`;
  return `${workArea}: work not authorized yet.`;
}
