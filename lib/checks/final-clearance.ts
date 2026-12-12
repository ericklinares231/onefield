// A PCM final clearance from one visit's data sheet, for the final-clearance
// skill (.claude/skills/final-clearance) until the app builds the report.
// Built on the app's own code, so the skill and the app always agree:
// sampleRun (minutes, litres, flow drift), visitResults (f/cc with the blank
// subtracted, NFO) and clearanceVerdict (enough samples, under 0.01). This file
// only adds the checks a typed-up sheet needs: duplicate IDs, sheet totals that
// don't match the times, a blank with fibers on it.

import { sampleRun } from "@/lib/calc/sample-run";
import { clearanceVerdict, type SampleForResult, visitResults } from "@/lib/calc/sample-result";
import { clearanceMinimum, type Minimums } from "./minimums";

export type SheetSample = {
  id: string;
  /** FC final clearance or FB field blank; anything else is refused. */
  type: string;
  location: string;
  /** Pre and post flow, LPM, as written. A blank has none. */
  preLpm?: number;
  postLpm?: number;
  /** "HH:MM", 24-hour, as written. */
  start?: string;
  stop?: string;
  fibers: number;
  fields: number;
  /** The sheet's own minutes and volume, only to compare. */
  typedMinutes?: number | null;
  typedVolume?: number | null;
};

export type ClearanceInput = {
  samples: SheetSample[];
  squareFeet: number;
  minimums: Pick<Minimums, "clearanceUnder1500" | "clearanceUnder5000" | "clearance5000Up">;
};

export type ClearanceRow = {
  id: string;
  type: "FC" | "FB";
  location: string;
  minutes: number | null;
  litres: number | null;
  /** As printed: "<0.01", an f/cc, "NFO" or a blank's count; or what's missing. */
  result: string;
};

export type ClearanceTable = {
  rows: ClearanceRow[];
  passes: boolean;
  need: number;
  have: number;
  /** "stop": no letter. "review": the reviewer must look. */
  flags: { level: "stop" | "review"; text: string }[];
};

const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
// Any fixed day: only the clock times matter (minutes come from them, like the paper sheet).
const iso = (clock: string) => `2000-01-01T${clock}:00Z`;

export function finalClearance(input: ClearanceInput): ClearanceTable {
  const flags: ClearanceTable["flags"] = [];
  const stop = (text: string) => flags.push({ level: "stop", text });
  const review = (text: string) => flags.push({ level: "review", text });

  const seen = new Set<string>();
  const kept: (SheetSample & { type: "FC" | "FB" })[] = [];
  for (const s of input.samples) {
    const key = s.id.trim().toUpperCase();
    if (seen.has(key)) stop(`Sample ID ${s.id.trim()} is used twice.`);
    seen.add(key);
    if (s.type !== "FC" && s.type !== "FB") stop(`${s.id}: type ${s.type} isn't a final clearance (FC) or field blank (FB) sample; it's left out.`);
    else kept.push({ ...s, id: s.id.trim(), type: s.type });
  }

  const forResult: SampleForResult[] = kept.map((s) => ({
    id: s.id,
    code: s.id,
    workArea: "clearance",
    purpose: s.type === "FB" ? "blank" : "clearance",
    method: "PCM",
    utcOffsetMinutes: 0,
    startedAt: s.start ? iso(s.start) : null,
    // A blank isn't pumped; a clearance sample with no stop time is "missing".
    stoppedAt: s.stop ? iso(s.stop) : s.type === "FB" ? iso("00:00") : null,
    flowPreLpm: isNumber(s.preLpm) ? s.preLpm : null,
    flowPostLpm: isNumber(s.postLpm) ? s.postLpm : null,
  }));
  const counts = new Map(kept.map((s) => [s.id, { fibers: s.fibers, fields: s.fields }]));
  const results = visitResults(forResult, counts);

  const rows: ClearanceRow[] = kept.map((s) => {
    const r = results.get(s.id);
    if (s.type === "FB") {
      if (s.fibers > 0) review(`Field blank ${s.id} has ${s.fibers} fibers / ${s.fields} fields: check it wasn't contaminated.`);
      return { id: s.id, type: s.type, location: s.location, minutes: null, litres: null, result: r?.text ?? "not counted" };
    }
    let minutes: number | null = null;
    let litres: number | null = null;
    if (s.start && s.stop && isNumber(s.preLpm) && isNumber(s.postLpm)) {
      try {
        const run = sampleRun({ startedAt: iso(s.start), stoppedAt: iso(s.stop), utcOffsetMinutes: 0, flowPreLpm: s.preLpm, flowPostLpm: s.postLpm });
        ({ minutes, litres } = run);
        if (run.driftNote) review(`${s.id}: ${run.driftNote}`);
        if (isNumber(s.typedMinutes) && s.typedMinutes !== minutes) review(`${s.id}: the sheet says ${s.typedMinutes} minutes; ${s.start} to ${s.stop} is ${minutes}.`);
        if (isNumber(s.typedVolume) && Math.abs(s.typedVolume - litres) >= 1) review(`${s.id}: the sheet says ${s.typedVolume} L; worked out it's ${litres} L.`);
      } catch {
        // visitResults reports the same problem in plain words below.
      }
    } else {
      stop(`${s.id}: a start or stop time, or the pre or post flow, isn't recorded, so its volume can't be worked out.`);
    }
    if (r?.kind === "problem") stop(`${s.id}: ${r.text}`);
    if (r?.kind === "result" && r.belowBlank) stop(`${s.id}: fewer fibers than the field blank, so the blank may be contaminated: no result.`);
    if (r?.kind === "result" && r.overLimit) stop(`${s.id}: ${r.text} f/cc is not below 0.01: the clearance fails.`);
    return { id: s.id, type: s.type, location: s.location, minutes, litres, result: r?.kind === "result" && !r.belowBlank ? r.text : (r?.text ?? "no result") };
  });

  const fc = forResult.filter((s) => s.purpose === "clearance");
  const need = clearanceMinimum(input.squareFeet, { prepBackground: 0, abatementArea: 0, excursionPerPersonal: 0, ...input.minimums });
  const verdict = clearanceVerdict(fc, results, { count: need, why: `${input.squareFeet.toLocaleString("en-US")} SF containment`, change: null });
  if (verdict.kind === "flag" || verdict.kind === "waiting") stop(verdict.text);
  if (fc.length === 0) stop("No final clearance samples.");
  if (kept.every((s) => s.type !== "FB")) stop("No field blank was counted, so no result can be worked out.");

  const passes = verdict.kind === "passes" && flags.every((f) => f.level !== "stop");
  return { rows, passes, need, have: fc.length, flags: [...new Map(flags.map((f) => [f.text, f])).values()] };
}
