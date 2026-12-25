// Sampling minimums: which version of the firm's minimums applies to a visit,
// which on-site change (if any) overrides one, and what a work area is short
// of. Flags warn; nothing is blocked. The IH chooses the counts and places; the
// app only flags shortfalls (CLAUDE.md).

export type Minimums = {
  prepBackground: number;
  abatementArea: number;
  clearanceUnder1500: number;
  clearanceUnder5000: number;
  clearance5000Up: number;
  excursionPerPersonal: number;
};

export type MinimumsVersion = Minimums & { id: string; savedAt: string; by: string | null };

export type Rule = "prep_background" | "abatement_area" | "clearance";
export const RULES: readonly Rule[] = ["prep_background", "abatement_area", "clearance"];
export const RULE_LABEL: Record<Rule, string> = {
  prep_background: "Background samples (prep work)",
  abatement_area: "Area samples outside the containment (abatement)",
  clearance: "Final clearance samples",
};

export type Activities = { prep: boolean; abatement: boolean; clearance: boolean };

export type MinimumChange = {
  id: string;
  visitId: string;
  workArea: string;
  rule: Rule;
  minimum: number;
  appliesTo: "today" | "job";
  reason: string;
  savedAt: string;
  by: string;
};

const MAX_MINIMUM = 20;

/** The newest version saved at or before the visit's check-in (null: none, which is flagged). */
export function minimumsInEffect(versions: MinimumsVersion[], checkedInAt: string): MinimumsVersion | null {
  const at = Date.parse(checkedInAt);
  let best: MinimumsVersion | null = null;
  for (const v of versions) {
    if (Date.parse(v.savedAt) <= at && (!best || Date.parse(v.savedAt) > Date.parse(best.savedAt))) best = v;
  }
  return best;
}

/** Final clearance samples needed for a containment of this size. */
export function clearanceMinimum(squareFeet: number, m: Minimums): number {
  if (!Number.isInteger(squareFeet) || squareFeet <= 0) throw new Error(`Containment size must be whole square feet above 0 (got ${squareFeet})`);
  if (squareFeet < 1500) return m.clearanceUnder1500;
  if (squareFeet < 5000) return m.clearanceUnder5000;
  return m.clearance5000Up;
}

/**
 * The on-site change that sets this rule for this work area on this visit:
 * the newest one made on this visit, or a "rest of the job" one made while
 * this visit was still open or before it started (another tech on the job the
 * same day gets it too; a visit already checked out keeps what it had).
 */
export type VisitTimes = { id: string; checkedInAt: string; checkedOutAt: string | null };

export function changeInEffect(changes: MinimumChange[], visit: VisitTimes, workArea: string, rule: Rule): MinimumChange | null {
  const end = visit.checkedOutAt === null ? Infinity : Date.parse(visit.checkedOutAt);
  const applies = changes.filter(
    (c) => c.workArea === workArea && c.rule === rule && (c.visitId === visit.id || (c.appliesTo === "job" && Date.parse(c.savedAt) <= end)),
  );
  applies.sort((a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt));
  return applies[applies.length - 1] ?? null;
}

/** What one rule needs in a work area today, and why. */
export type Need = { count: number; why: string; change: MinimumChange | null } | { problem: string };

export function needFor(
  rule: Rule,
  ctx: { minimums: Minimums | null; squareFeet: number | null; changes: MinimumChange[]; visit: VisitTimes; workArea: string },
): Need {
  const change = changeInEffect(ctx.changes, ctx.visit, ctx.workArea, rule);
  if (change) {
    const scope = change.appliesTo === "today" ? "today" : "for the rest of the job";
    return { count: change.minimum, why: `set on site to ${change.minimum} ${scope} by ${change.by}: ${change.reason}`, change };
  }
  if (!ctx.minimums) return { problem: "No firm minimums were in place when this visit started." };
  if (rule === "prep_background") return { count: ctx.minimums.prepBackground, why: "firm minimum", change: null };
  if (rule === "abatement_area") return { count: ctx.minimums.abatementArea, why: "firm minimum", change: null };
  // One number at every size (the pilot firm's IH, 2026-12-12: "2 whatever the containment
  // size"): no size needed. Size bands apply only when the firm sets different numbers.
  const m = ctx.minimums;
  if (m.clearanceUnder1500 === m.clearanceUnder5000 && m.clearanceUnder5000 === m.clearance5000Up) {
    return { count: m.clearanceUnder1500, why: "firm minimum, any containment size", change: null };
  }
  if (ctx.squareFeet === null) return { problem: "No containment size recorded, so the number of clearance samples needed can't be worked out." };
  const count = clearanceMinimum(ctx.squareFeet, ctx.minimums);
  return { count, why: `${ctx.squareFeet.toLocaleString("en-US")} SF`, change: null };
}

export type SamplePurpose = "blank" | "background" | "area" | "inside" | "personal" | "excursion" | "clearance";
const PURPOSE_OF: Record<Rule, SamplePurpose> = { prep_background: "background", abatement_area: "area", clearance: "clearance" };

export type MinimumLine = {
  rule: Rule;
  have: number;
  need: Need;
  /** true when the count meets the need; false when short or the need can't be worked out. */
  met: boolean;
  text: string;
};

/** Each rule that applies to the work area's work today, with its count and whether it's met. */
export function areaMinimums(ctx: {
  activities: Activities | null;
  samples: { workArea: string; purpose: SamplePurpose }[];
  minimums: Minimums | null;
  squareFeet: number | null;
  changes: MinimumChange[];
  visit: VisitTimes;
  workArea: string;
}): MinimumLine[] {
  if (!ctx.activities) return [];
  const rules: Rule[] = [];
  if (ctx.activities.prep) rules.push("prep_background");
  if (ctx.activities.abatement) rules.push("abatement_area");
  if (ctx.activities.clearance) rules.push("clearance");
  return rules.map((rule) => {
    const have = ctx.samples.filter((s) => s.workArea === ctx.workArea && s.purpose === PURPOSE_OF[rule]).length;
    const need = needFor(rule, ctx);
    const label = RULE_LABEL[rule];
    if ("problem" in need) return { rule, have, need, met: false, text: `${label}: ${have}. ${need.problem}` };
    const met = have >= need.count;
    return { rule, have, need, met, text: `${label}: ${have} of ${need.count} (${need.why})` };
  });
}

/** A minimum as the IH types it on site: a whole number, 0 to 20. */
export function readMinimum(typed: unknown): { ok: true; minimum: number } | { ok: false; problem: string } {
  const t = typeof typed === "string" ? typed.trim() : "";
  if (!/^\d{1,2}$/.test(t)) return { ok: false, problem: "Enter the number of samples as a whole number, e.g. 2." };
  const minimum = Number(t);
  if (minimum > MAX_MINIMUM) return { ok: false, problem: `${minimum} is more than ${MAX_MINIMUM}. Check the number.` };
  return { ok: true, minimum };
}

/** The firm's minimums as an admin types them (every box filled; no defaults). */
export function readMinimums(typed: Record<keyof Minimums, string>): { ok: true; minimums: Minimums } | { ok: false; problem: string } {
  const out = {} as Minimums;
  const labels: Record<keyof Minimums, string> = {
    prepBackground: "background samples on a prep day",
    abatementArea: "area samples on an abatement day",
    clearanceUnder1500: "clearance samples under 1,500 SF",
    clearanceUnder5000: "clearance samples under 5,000 SF",
    clearance5000Up: "clearance samples at 5,000 SF and up",
    excursionPerPersonal: "excursion samples per worker with a personal sample",
  };
  for (const key of Object.keys(labels) as (keyof Minimums)[]) {
    const r = readMinimum(typed[key] ?? "");
    if (!r.ok) return { ok: false, problem: `${labels[key][0].toUpperCase()}${labels[key].slice(1)}: ${r.problem}` };
    out[key] = r.minimum;
  }
  if (out.clearanceUnder1500 < 1 || out.clearanceUnder5000 < 1 || out.clearance5000Up < 1) {
    return { ok: false, problem: "A final clearance needs at least 1 sample." };
  }
  if (out.excursionPerPersonal > 5) return { ok: false, problem: "Excursion samples per worker: 5 at most." };
  return { ok: true, minimums: out };
}

export type ActivityRecord = Activities & { id: string; visitId: string; workArea: string; savedAt: string };

/** Today's work in a work area: the newest answer on this visit (null: not answered yet). */
export function activitiesFor(rows: ActivityRecord[], visitId: string, workArea: string): ActivityRecord | null {
  const mine = rows.filter((r) => r.visitId === visitId && r.workArea === workArea);
  mine.sort((a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt));
  return mine[mine.length - 1] ?? null;
}

/** The last answer for this work area on an earlier visit, offered as "Same as last time". */
export function previousActivities(rows: ActivityRecord[], visitId: string, workArea: string): ActivityRecord | null {
  const earlier = rows.filter((r) => r.visitId !== visitId && r.workArea === workArea);
  earlier.sort((a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt));
  return earlier[earlier.length - 1] ?? null;
}

const ACTIVITY_WORDS: [keyof Activities, string][] = [
  ["prep", "Prep work"],
  ["abatement", "Abatement"],
  ["clearance", "Final clearance"],
];
export const ACTIVITY_KEYS = ACTIVITY_WORDS.map(([k]) => k);
export const ACTIVITY_LABEL = Object.fromEntries(ACTIVITY_WORDS) as Record<keyof Activities, string>;

/** "Prep work and abatement" */
export function activitiesText(a: Activities): string {
  const words = ACTIVITY_WORDS.filter(([k]) => a[k]).map(([, w], i) => (i === 0 ? w : w.toLowerCase()));
  if (words.length <= 1) return words[0] ?? "Nothing";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}
