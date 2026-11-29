// Everything a visit's screens show about sampling minimums, per work area:
// today's work, the last visit's answer, each rule's count against what it
// needs, and the clearance need for the clearance verdict.
import {
  type ActivityRecord,
  activitiesFor,
  areaMinimums,
  type MinimumChange,
  type MinimumLine,
  type MinimumsVersion,
  minimumsInEffect,
  type Need,
  needFor,
  previousActivities,
  type SamplePurpose,
} from "./minimums";

export type AreaMinimums = {
  workArea: string;
  today: ActivityRecord | null;
  previous: ActivityRecord | null;
  lines: MinimumLine[];
  clearanceNeed: Need;
  /** On-site changes made on this visit, for the reviewer. */
  changesToday: MinimumChange[];
};

export function visitMinimums(ctx: {
  visit: { id: string; checkedInAt: string };
  /** Work areas from morning setup; areas that only have samples or answers are added. */
  workAreas: string[];
  activities: ActivityRecord[];
  samples: { workArea: string; purpose: SamplePurpose }[];
  versions: MinimumsVersion[];
  sizes: Map<string, number>;
  changes: MinimumChange[];
}): { areas: AreaMinimums[]; noMinimums: boolean } {
  const minimums = minimumsInEffect(ctx.versions, ctx.visit.checkedInAt);
  const names = [
    ...new Set([
      ...ctx.workAreas,
      ...ctx.samples.map((s) => s.workArea),
      ...ctx.activities.filter((a) => a.visitId === ctx.visit.id).map((a) => a.workArea),
    ]),
  ];
  const areas = names.map((workArea) => {
    const today = activitiesFor(ctx.activities, ctx.visit.id, workArea);
    const shared = { minimums, squareFeet: ctx.sizes.get(workArea) ?? null, changes: ctx.changes, visit: ctx.visit, workArea };
    return {
      workArea,
      today,
      previous: previousActivities(ctx.activities, ctx.visit.id, workArea),
      lines: areaMinimums({ ...shared, activities: today, samples: ctx.samples }),
      clearanceNeed: needFor("clearance", shared),
      changesToday: ctx.changes.filter((c) => c.visitId === ctx.visit.id && c.workArea === workArea),
    };
  });
  return { areas, noMinimums: minimums === null };
}

/** The plain-words shortfalls for check-out and the reviewer: unmet rules and unanswered work. */
export function shortfalls(areas: AreaMinimums[]): string[] {
  return areas.flatMap((a) => [
    ...(a.today ? [] : [`${a.workArea}: today's work not answered, so its minimums can't be checked.`]),
    ...a.lines.filter((l) => !l.met).map((l) => `${a.workArea}: ${l.text}`),
  ]);
}
