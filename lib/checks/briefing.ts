// The supervisor briefing: what a complete set of answers looks like, what
// gets flagged, and what changed since the briefing it was carried over from.
// Day 1 for a work area: every answer is given. Later days: each group is
// confirmed "same" or changed, and the changes are worked out here.

export type Containment = "full" | "mini" | "none";
export type Decon = "three_stage" | "other";
export type Exhaust = "exterior" | "other";
export type Respirator = "half_mask_hepa" | "full_face_hepa" | "papr";

export type BriefingAnswers = {
  supervisorName: string;
  containment: Containment;
  decon: Decon | null;
  deconOther: string | null;
  negativeAirCount: number | null;
  exhaust: Exhaust | null;
  exhaustOther: string | null;
  respirator: Respirator;
  fullBodySuits: boolean;
  personalSamplesRequested: boolean;
};

/** The lines confirmed one by one on later days (as on the Briefing mockup). */
export const BRIEFING_GROUPS = ["supervisor", "containment", "negativeAir", "ppe", "personalSamples"] as const;
export type BriefingGroup = (typeof BRIEFING_GROUPS)[number];
export type Confirmation = "same" | "changed";

export const GROUP_LABEL: Record<BriefingGroup, string> = {
  supervisor: "Abatement supervisor",
  containment: "Containment",
  negativeAir: "Negative air machines",
  ppe: "Respirators and PPE",
  personalSamples: "Personal samples requested",
};

export const CONTAINMENT_LABEL: Record<Containment, string> = {
  full: "Full containment",
  mini: "Mini containment",
  none: "No containment",
};

export const RESPIRATOR_LABEL: Record<Respirator, string> = {
  half_mask_hepa: "Half-mask with HEPA cartridges",
  full_face_hepa: "Full-face with HEPA cartridges",
  papr: "PAPR",
};

const MAX_TEXT = 200;
const MAX_MACHINES = 50;

const clean = (s: string | null) => (s === null ? null : s.trim());

/**
 * Checks a full set of answers. Returns what must be fixed before saving
 * (nothing is ever filled in with a default), or the cleaned answers.
 */
export function checkBriefingAnswers(a: BriefingAnswers): { ok: true; answers: BriefingAnswers } | { ok: false; problem: string } {
  const supervisorName = a.supervisorName.trim();
  if (!supervisorName) return { ok: false, problem: "Enter the abatement supervisor's name." };
  if (supervisorName.length > 120) return { ok: false, problem: "Keep the supervisor's name under 120 characters." };
  if (!(a.containment in CONTAINMENT_LABEL)) return { ok: false, problem: "Choose the containment type." };
  if (!(a.respirator in RESPIRATOR_LABEL)) return { ok: false, problem: "Choose the respirator type." };
  if (typeof a.fullBodySuits !== "boolean") return { ok: false, problem: "Answer whether workers wear full-body suits." };
  if (typeof a.personalSamplesRequested !== "boolean") {
    return { ok: false, problem: "Answer whether personal samples were requested." };
  }

  const base = { supervisorName, containment: a.containment, respirator: a.respirator, fullBodySuits: a.fullBodySuits, personalSamplesRequested: a.personalSamplesRequested };
  if (a.containment === "none") {
    // Decon and negative air aren't asked without containment.
    return { ok: true, answers: { ...base, decon: null, deconOther: null, negativeAirCount: null, exhaust: null, exhaustOther: null } };
  }

  if (a.decon !== "three_stage" && a.decon !== "other") return { ok: false, problem: "Choose the decon setup." };
  const deconOther = a.decon === "other" ? clean(a.deconOther) : null;
  if (a.decon === "other" && !deconOther) return { ok: false, problem: "Describe the decon setup." };
  if (deconOther && deconOther.length > MAX_TEXT) return { ok: false, problem: `Keep the decon description under ${MAX_TEXT} characters.` };

  const count = a.negativeAirCount;
  if (count === null || !Number.isInteger(count) || count < 0 || count > MAX_MACHINES) {
    return { ok: false, problem: "Enter how many negative air machines are set up (0 if none)." };
  }
  if (count === 0) return { ok: true, answers: { ...base, decon: a.decon, deconOther, negativeAirCount: 0, exhaust: null, exhaustOther: null } };

  if (a.exhaust !== "exterior" && a.exhaust !== "other") return { ok: false, problem: "Choose where the negative air machines exhaust." };
  const exhaustOther = a.exhaust === "other" ? clean(a.exhaustOther) : null;
  if (a.exhaust === "other" && !exhaustOther) return { ok: false, problem: "Describe where the negative air machines exhaust." };
  if (exhaustOther && exhaustOther.length > MAX_TEXT) return { ok: false, problem: `Keep the exhaust description under ${MAX_TEXT} characters.` };

  return { ok: true, answers: { ...base, decon: a.decon, deconOther, negativeAirCount: count, exhaust: a.exhaust, exhaustOther } };
}

/** Flags for the reviewer that don't stop the save. */
export function briefingFlags(a: BriefingAnswers): string[] {
  const flags: string[] = [];
  if (a.containment === "full" && a.negativeAirCount === 0) {
    flags.push("Full containment with no negative air machines.");
  }
  return flags;
}

/** How one group reads, in words (used for "same / changed" and the log). */
export function describeGroup(a: BriefingAnswers, group: BriefingGroup): string {
  switch (group) {
    case "supervisor":
      return a.supervisorName;
    case "containment":
      if (a.containment === "none") return CONTAINMENT_LABEL.none;
      return `${CONTAINMENT_LABEL[a.containment]} · ${a.decon === "three_stage" ? "three-stage decon" : `decon: ${a.deconOther}`}`;
    case "negativeAir":
      if (a.negativeAirCount === null) return "Not asked (no containment)";
      if (a.negativeAirCount === 0) return "None";
      return `${a.negativeAirCount} · exhaust ${a.exhaust === "exterior" ? "to the exterior" : `to ${a.exhaustOther}`}`;
    case "ppe":
      return `${RESPIRATOR_LABEL[a.respirator]} · ${a.fullBodySuits ? "full-body suits" : "no full-body suits"}`;
    case "personalSamples":
      return a.personalSamplesRequested ? "Yes" : "No";
  }
}

export type BriefingChange = { group: BriefingGroup; from: string; to: string };

/** What differs between the earlier briefing and this one, group by group. */
export function briefingChanges(previous: BriefingAnswers, next: BriefingAnswers): BriefingChange[] {
  return BRIEFING_GROUPS.flatMap((group) => {
    const from = describeGroup(previous, group);
    const to = describeGroup(next, group);
    return from === to ? [] : [{ group, from, to }];
  });
}

/**
 * On a carried-over briefing, every group must have been tapped "same" or
 * "change", and the taps must match the answers: "same" means unchanged, and
 * "change" means something actually changed.
 */
export function checkConfirmations(
  previous: BriefingAnswers,
  next: BriefingAnswers,
  confirmations: Partial<Record<BriefingGroup, Confirmation>>,
): { ok: true } | { ok: false; problem: string } {
  const changed = new Set(briefingChanges(previous, next).map((c) => c.group));
  for (const group of BRIEFING_GROUPS) {
    const tap = confirmations[group];
    if (tap !== "same" && tap !== "changed") {
      return { ok: false, problem: `Confirm "${GROUP_LABEL[group]}": tap Same or Change.` };
    }
    if (tap === "same" && changed.has(group)) {
      return { ok: false, problem: `"${GROUP_LABEL[group]}" was marked Same but its answer changed.` };
    }
    if (tap === "changed" && !changed.has(group)) {
      return { ok: false, problem: `"${GROUP_LABEL[group]}" was marked Change but nothing changed. Tap Same instead.` };
    }
  }
  return { ok: true };
}
