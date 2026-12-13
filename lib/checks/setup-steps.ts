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

export type StepLink = {
  key: "briefing" | "scope" | "inspection" | "recheck";
  label: string;
  /** done ✓, open (tap to do it), locked (needs the briefing first). */
  state: "done" | "open" | "locked";
  /** The ?step= to open it (null: the work area's own page). */
  step: string | null;
  /** Plain words under the label. */
  note: string;
};

/**
 * Every part of a work area's setup, so the tech can open any of them directly
 * (owner, 2026-12-12). The briefing comes first: the scope and the inspection
 * depend on its answers (the inspection's checklist and manometer follow the
 * containment), so they say so until it's saved.
 */
export function setupLinks(p: AreaProgress, work: WorkStatus | null): StepLink[] {
  const needs = "After the briefing";
  const links: StepLink[] = [
    { key: "briefing", label: STEP_LABEL.briefing, state: p.briefing ? "done" : "open", step: null, note: p.briefing ? "Saved" : "Start here" },
    { key: "scope", label: STEP_LABEL.scope, state: !p.briefing ? "locked" : p.scope ? "done" : "open", step: "scope", note: !p.briefing ? needs : p.scope ? "Saved · tap to add more" : "Can be skipped and added later" },
    { key: "inspection", label: STEP_LABEL.inspection, state: !p.briefing ? "locked" : p.inspection ? "done" : "open", step: p.inspection ? null : "inspection", note: !p.briefing ? needs : p.inspection ? "Saved" : "Not done yet" },
  ];
  if (p.inspection && work && !work.authorized) {
    links.push({ key: "recheck", label: "Fix and check again", state: "open", step: "recheck", note: work.stop === "other" ? "Work not authorized yet" : "Work is stopped" });
  }
  return links;
}
