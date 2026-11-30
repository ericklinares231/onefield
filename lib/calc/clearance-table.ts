// The numbers for a PCM final clearance report, worked out from the field
// data sheet as the tech recorded it (times, flows, fibers counted). Used by
// the final-clearance skill (.claude/skills/final-clearance) until the app
// builds the report itself. Every number comes from these functions, never
// from the sheet's own totals: a typed minutes or volume that doesn't match is
// shown next to the worked-out one, never used.

import { blankDensity, blankText, fibersPerCc, resultText } from "./fcc";
import { minutesBetween } from "./time";
import { averageFlow, sampleVolumeLitres } from "./volume";
import { checkFlowDrift } from "../checks/flow-drift";
import { clearanceMinimum, type Minimums } from "../checks/minimums";

export type SheetSample = {
  id: string;
  /** FC final clearance, FB field blank (other types are refused here). */
  type: "FC" | "FB";
  location: string;
  /** Pre and post flow, LPM. A blank has none. */
  preLpm?: number;
  postLpm?: number;
  start?: string;
  stop?: string;
  fibers: number;
  fields: number;
  /** As typed on the sheet, only to compare. */
  typedMinutes?: number;
  typedVolume?: number;
};

export type ClearanceInput = {
  samples: SheetSample[];
  /** Containment size, whole square feet (for the firm's clearance minimum). */
  squareFeet: number;
  minimums: Pick<Minimums, "clearanceUnder1500" | "clearanceUnder5000" | "clearance5000Up">;
  /** The firm's flow change limit (0.05 = 5%). */
  flowDriftLimit: number;
};

export type ClearanceRow = {
  id: string;
  type: "FC" | "FB";
  location: string;
  minutes: number | null;
  litres: number | null;
  fibersPerField: string;
  fcc: number | null;
  result: string;
};

export type ClearanceTable = {
  rows: ClearanceRow[];
  /** Every FC sample below 0.01 f/cc, enough samples, and no blocking problem. */
  passes: boolean;
  need: number;
  have: number;
  /** Problems for the reviewer, in plain words. Any "stop" flag means no letter. */
  flags: { level: "stop" | "review"; text: string }[];
};

export function clearanceTable(input: ClearanceInput): ClearanceTable {
  const flags: ClearanceTable["flags"] = [];
  const seen = new Set<string>();
  for (const s of input.samples) {
    if (seen.has(s.id)) flags.push({ level: "stop", text: `Sample ID ${s.id} is used twice.` });
    seen.add(s.id);
    if (s.type !== "FC" && s.type !== "FB") flags.push({ level: "stop", text: `${s.id}: type ${String(s.type)} isn't a final clearance or field blank sample.` });
  }

  const blanks = input.samples.filter((s) => s.type === "FB");
  const fcs = input.samples.filter((s) => s.type === "FC");
  let density: number | null = null;
  if (blanks.length === 0) flags.push({ level: "stop", text: "No field blank was counted, so no result can be worked out." });
  else density = blankDensity(blanks.map((b) => ({ fibers: b.fibers, fields: b.fields })));

  const rows: ClearanceRow[] = input.samples.map((s) => {
    const fpf = `${s.fibers}/${s.fields}`;
    if (s.type === "FB") {
      return { id: s.id, type: s.type, location: s.location, minutes: null, litres: null, fibersPerField: fpf, fcc: null, result: blankText({ fibers: s.fibers, fields: s.fields }) };
    }
    if (!s.start || !s.stop || s.preLpm === undefined || s.postLpm === undefined) {
      flags.push({ level: "stop", text: `${s.id}: start, stop or a flow is missing, so its volume can't be worked out.` });
      return { id: s.id, type: s.type, location: s.location, minutes: null, litres: null, fibersPerField: fpf, fcc: null, result: "missing data" };
    }
    const minutes = minutesBetween(s.start, s.stop);
    const litres = sampleVolumeLitres(minutes, averageFlow(s.preLpm, s.postLpm));
    const drift = checkFlowDrift(s.preLpm, s.postLpm, input.flowDriftLimit);
    if (drift.flagged) flags.push({ level: "review", text: `${s.id}: flow changed ${(drift.change * 100).toFixed(1)}% from pre to post.` });
    if (s.typedMinutes !== undefined && s.typedMinutes !== minutes) {
      flags.push({ level: "review", text: `${s.id}: the sheet says ${s.typedMinutes} minutes; ${s.start} to ${s.stop} is ${minutes}.` });
    }
    if (s.typedVolume !== undefined && Math.abs(s.typedVolume - litres) >= 1) {
      flags.push({ level: "review", text: `${s.id}: the sheet says ${s.typedVolume} L; worked out it's ${litres} L.` });
    }
    const fcc = density === null ? null : fibersPerCc({ fibers: s.fibers, fields: s.fields }, density, litres);
    return { id: s.id, type: s.type, location: s.location, minutes, litres, fibersPerField: fpf, fcc, result: fcc === null ? "no blank" : resultText(fcc) };
  });

  const need = clearanceMinimum(input.squareFeet, {
    prepBackground: 0,
    abatementArea: 0,
    excursionPerPersonal: 0,
    ...input.minimums,
  });
  if (fcs.length < need) flags.push({ level: "stop", text: `${fcs.length} final clearance samples; a ${input.squareFeet} SF containment needs ${need}.` });
  const over = rows.filter((r) => r.type === "FC" && r.fcc !== null && r.result !== "<0.01");
  for (const r of over) flags.push({ level: "stop", text: `${r.id}: ${r.result} f/cc is not below 0.01: clearance fails.` });

  const passes = flags.every((f) => f.level !== "stop") && fcs.every((s) => rows.find((r) => r.id === s.id)?.result === "<0.01");
  return { rows, passes, need, have: fcs.length, flags };
}
