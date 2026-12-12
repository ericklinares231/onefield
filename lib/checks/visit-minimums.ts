// Everything a visit's screens show about sampling minimums, per work area:
// today's work, the last visit's answer, each rule's count against what it
// needs, and the clearance need for the clearance verdict; and per worker with
// a personal sample, their excursion samples against the firm's minimum.
import { workerLabel } from "./worker";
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
  type VisitTimes,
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

export type WorkerLine = { workerId: string; label: string; have: number; need: number | null; met: boolean; text: string };

export function visitMinimums(ctx: {
  visit: VisitTimes;
  /** Work areas from morning setup; areas that only have samples or answers are added. */
  workAreas: string[];
  activities: ActivityRecord[];
  samples: { workArea: string; purpose: SamplePurpose; workerId?: string | null }[];
  versions: MinimumsVersion[];
  sizes: Map<string, number>;
  changes: MinimumChange[];
  /** The job's workers (initials and number), for the excursion check. */
  workers?: { id: string; number: number; initials: string }[];
}): { areas: AreaMinimums[]; noMinimums: boolean; workerLines: WorkerLine[] } {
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
  return { areas, noMinimums: minimums === null, workerLines: excursionLines(ctx.samples, ctx.workers ?? [], minimums?.excursionPerPersonal ?? null) };
}

export const NO_MINIMUMS_TEXT = "No firm minimums were in place when this visit started.";

/** Each worker with a personal sample on the visit needs this many excursion samples on it. */
export function excursionLines(
  samples: { purpose: SamplePurpose; workerId?: string | null }[],
  workers: { id: string; number: number; initials: string }[],
  need: number | null,
): WorkerLine[] {
  const withPersonal = [...new Set(samples.filter((s) => s.purpose === "personal" && s.workerId).map((s) => s.workerId as string))];
  return withPersonal.map((workerId) => {
    const w = workers.find((x) => x.id === workerId);
    const label = w ? workerLabel(w) : "A worker";
    const have = samples.filter((s) => s.purpose === "excursion" && s.workerId === workerId).length;
    if (need === null) return { workerId, label, have, need, met: false, text: `${label}: excursion samples ${have}. ${NO_MINIMUMS_TEXT}` };
    const met = have >= need;
    return { workerId, label, have, need, met, text: `${label}: excursion samples ${have} of ${need} (firm minimum)` };
  });
}

/** The plain-words shortfalls for check-out and the reviewer: unmet rules, unanswered work, workers short of excursion samples. */
export function shortfalls(areas: AreaMinimums[], workerLines: WorkerLine[] = []): string[] {
  return [
    ...areas.flatMap((a) => [
      ...(a.today ? [] : [`${a.workArea}: today's work not answered, so its minimums can't be checked.`]),
      ...a.lines.filter((l) => !l.met).map((l) => `${a.workArea}: ${l.text}`),
    ]),
    ...workerLines.filter((l) => !l.met).map((l) => l.text),
  ];
}

/**
 * A checked-out visit's shortfalls for the dashboard: the same lines as check-out,
 * plus "no firm minimums" only when the visit had something to check (a work area
 * or a worker), so a visit with no air sampling (e.g. mold) is never listed.
 */
export function visitShortfallLines(m: { areas: AreaMinimums[]; noMinimums: boolean; workerLines: WorkerLine[] }): string[] {
  const lines = shortfalls(m.areas, m.workerLines);
  if (m.noMinimums && (m.areas.length > 0 || m.workerLines.length > 0)) lines.unshift(NO_MINIMUMS_TEXT);
  return lines;
}
