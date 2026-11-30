// Which step of morning setup a work area is on, so a tech who leaves (phone
// locks, a call, the visit screen) comes back to the same place:
//   Step 1 of 3 Supervisor briefing → 2 of 3 Today's scope → 3 of 3 Pre-work inspection.
// Scope is not required: the tech can skip it and come back later.

import type { WorkStatus } from "./work-status";

export const SETUP_STEPS = ["briefing", "scope", "inspection"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number] | "done";

export const STEP_LABEL: Record<(typeof SETUP_STEPS)[number], string> = {
  briefing: "Supervisor briefing",
  scope: "Today's scope",
  inspection: "Pre-work inspection",
};

export type AreaProgress = { briefing: boolean; scope: boolean; inspection: boolean };

/** The step to show. `requested` comes from the address (e.g. after "Skip for now"). */
export function currentStep(p: AreaProgress, requested: string | undefined): SetupStep {
  if (!p.briefing) return "briefing";
  if (requested === "scope") return "scope"; // also to add more to today's scope later
  if (requested === "inspection" && !p.inspection) return "inspection";
  if (!p.scope && !p.inspection) return "scope";
  if (!p.inspection) return "inspection";
  return "done";
}

/** "Step 2 of 3" */
export function stepNumber(step: (typeof SETUP_STEPS)[number]): number {
  return SETUP_STEPS.indexOf(step) + 1;
}

/** The words on the visit screen for one work area. */
export function progressText(p: AreaProgress, work: WorkStatus | null): string {
  if (p.inspection) {
    const auth = work?.authorized
      ? "work authorized"
      : work?.stop === "fail"
        ? "work stopped (pressure failing)"
        : work?.stop === "no-manometer"
          ? "work stopped (no manometer)"
          : "work not authorized yet";
    return p.scope ? `Done · ${auth}` : `Done · ${auth} · scope not entered`;
  }
  if (p.scope) return "Briefing ✓ · scope ✓ · inspection left";
  return "Briefing ✓ · scope and inspection left";
}
