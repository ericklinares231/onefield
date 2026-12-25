// The Asbestos Monitoring Data Sheet as it prints, in the pilot firm's layout
// (page 2 of its Word template; Test job F): the same header lines as the
// daily log, one row per sample (Sample ID, Sampling Location, Sample Type,
// Flow rate L/Minute, Start, Stop, Total Minutes, Total Volume, Fibers/Field,
// Results F/cc), COMMENTS, and the key of sample types. Every number comes
// from the app's own tested calculations (sampleRun, visitResults): minutes
// and litres from the pump taps, f/cc with the field blank subtracted; never
// the sheet's typed totals or the firm's spreadsheet formula. Both flows print
// ("10.0 / 10.0") so a pump that dropped can't hide; a sample not counted yet
// says so (owner, 2026-12-12). Every recorded value prints; anything missing,
// entered later, below the blank or not below 0.01 f/cc is said under COMMENTS,
// never hidden behind a clean result. Pure.

import { visitResults } from "@/lib/calc/sample-result";
import { sampleFlags } from "@/lib/checks/samples";
import { sampleRun } from "@/lib/calc/sample-run";
import type { Count } from "@/lib/calc/fcc";
import { minutesBetween } from "@/lib/calc/time";
import { localClock } from "@/lib/checks/visit-details";
import type { AirSample } from "@/lib/db/samples";
import type { DailyLog } from "./daily-log";

export const DATA_SHEET_COLUMNS = [
  "Sample ID",
  "Sampling Location",
  "Sample Type",
  "Flow rate L/Minute",
  "Start Time",
  "Stop Time",
  "Total Minutes",
  "Total Volume",
  "Fibers/ Field",
  "Results F/cc",
] as const;

export type DataSheet = {
  title: string;
  header: DailyLog["header"];
  rows: string[][];
  /** Results that couldn't be worked out, and why; printed under COMMENTS. */
  comments: string[];
  /** The firm's sample types, for the key. */
  key: [code: string, label: string][];
};

/** A flow as recorded (10 → "10.0", 2.25 stays "2.25"). */
const flow = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const litres = (n: number) => Number(n.toFixed(1)).toLocaleString("en-US");
const NONE = "N/A";
const NOT_RECORDED = "Not recorded";
const NOT_WORKED_OUT = "Not worked out";

export function buildDataSheet(input: {
  header: DailyLog["header"];
  samples: AirSample[];
  /** The newest fiber count per sample id (newestCounts). */
  counts: Map<string, Count>;
  /** The firm's sample types, active or not, to label the key. */
  sampleTypes: { code: string; label: string }[];
}): DataSheet {
  const results = visitResults(input.samples, input.counts);
  // Each comment once, in sample order (a blank problem affects every sample but is said once).
  const comments = new Set<string>();

  const rows = input.samples.map((s) => {
    const note = (text: string) => comments.add(`${s.code}: ${text}`);
    const count = input.counts.get(s.id);
    const fibers = count ? `${count.fibers}/${count.fields}` : s.method === "TEM" ? NONE : "Not counted yet";

    // The result as printed, and anything the reviewer must see about it.
    const r = results.get(s.id);
    let result = NOT_WORKED_OUT;
    if (r?.kind === "blank") result = r.text;
    else if (r?.kind === "result") {
      // Fewer fibers per field than the blank (a negative f/cc). Exactly 0 (0 fibers, clean blank) is a real <0.01.
      if (r.fcc < 0) {
        note("fewer fibers per field than the field blank: check the counts.");
      } else {
        result = r.text;
        if (r.overLimit) note(`${r.fcc.toFixed(4)} f/cc: not below 0.01 f/cc.`);
      }
    } else if (r?.kind === "waiting") {
      result = s.method === "TEM" ? "TEM: from the lab" : count ? NOT_WORKED_OUT : "Not counted yet";
    } else if (r?.kind === "problem") {
      const why = r.text.replace(/^.*? counted\. /, "");
      // Missing times or flows are said below; a blank problem once for the visit.
      if (/field blank/i.test(why)) comments.add(`Results not worked out: ${why}`);
      else if (!/times or flows are missing|volume can't be worked out/.test(why)) note(why);
    }

    if (s.purpose === "blank") return [s.code, s.location, s.sampleType, NONE, NONE, NONE, NONE, NONE, fibers, result];

    // Pumped sample: every recorded value prints; anything missing says so.
    const pre = s.flowPreLpm === null ? NOT_RECORDED : flow(s.flowPreLpm);
    const post = s.flowPostLpm === null ? NOT_RECORDED : flow(s.flowPostLpm);
    if (s.flowPreLpm === null) note("flow before sampling not recorded.");
    if (s.flowPostLpm === null) note("flow after sampling not recorded.");
    const start = s.startedAt ? localClock(s.startedAt, s.utcOffsetMinutes) : NOT_RECORDED;
    const stop = s.stoppedAt ? localClock(s.stoppedAt, s.utcOffsetMinutes) : NOT_RECORDED;
    if (!s.startedAt) note("start not recorded.");
    if (!s.stoppedAt) note("stop not recorded.");
    if (s.startEnteredLater) note(`start time entered later (${s.startReason ?? ""}).`);
    if (s.stopEnteredLater) note(`stop time entered later (${s.stopReason ?? ""}).`);
    // The pump-calibration flags (CLAUDE.md: flagged for the reviewer) go on the signed sheet too.
    for (const f of sampleFlags(s)) if (!/entered later/i.test(f.text)) note(f.text.charAt(0).toLowerCase() + f.text.slice(1));

    let minutes = NOT_WORKED_OUT;
    let volume = NOT_WORKED_OUT;
    if (s.startedAt && s.stoppedAt) {
      try {
        minutes = String(minutesBetween(start, stop));
        if (s.flowPreLpm !== null && s.flowPostLpm !== null) {
          const run = sampleRun({ startedAt: s.startedAt, stoppedAt: s.stoppedAt, utcOffsetMinutes: s.utcOffsetMinutes, flowPreLpm: s.flowPreLpm, flowPostLpm: s.flowPostLpm });
          volume = litres(run.litres);
          if (run.driftNote) note(run.driftNote);
        }
      } catch (e) {
        note(`minutes couldn't be worked out (${e instanceof Error ? e.message : String(e)}).`);
      }
    }
    return [s.code, s.location, s.sampleType, `${pre} / ${post}`, start, stop, minutes, volume, fibers, result];
  });

  // The key: the types used on this sheet, with the firm's own labels.
  const used = [...new Set(input.samples.map((s) => s.sampleType))];
  const key = used.map((code): [string, string] => [code, input.sampleTypes.find((t) => t.code === code)?.label ?? "Not in the firm's list of sample types"]);

  return { title: "Asbestos Monitoring Data Sheet", header: input.header, rows, comments: [...comments], key };
}
