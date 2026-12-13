// The Asbestos Monitoring Data Sheet as it prints, in the pilot firm's layout
// (page 2 of its Word template; Test job F): the same header lines as the
// daily log, one row per sample (Sample ID, Sampling Location, Sample Type,
// Flow rate L/Minute, Start, Stop, Total Minutes, Total Volume, Fibers/Field,
// Results F/cc), COMMENTS, and the key of sample types. Every number comes
// from the app's own tested calculations (sampleRun, visitResults): minutes
// and litres from the pump taps, f/cc with the field blank subtracted; never
// the sheet's typed totals or the firm's spreadsheet formula. Both flows print
// ("10.0 / 10.0") so a pump that dropped can't hide; a sample not counted yet
// says so (owner, 2026-12-12). Pure.

import { visitResults } from "@/lib/calc/sample-result";
import { sampleRun } from "@/lib/calc/sample-run";
import type { Count } from "@/lib/calc/fcc";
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

export function buildDataSheet(input: {
  header: DailyLog["header"];
  samples: AirSample[];
  /** The newest fiber count per sample id. */
  counts: Map<string, Count>;
  sampleTypes: { code: string; label: string }[];
}): DataSheet {
  const results = visitResults(input.samples, input.counts);
  const comments: string[] = [];
  const rows = input.samples.map((s) => {
    const count = input.counts.get(s.id);
    const fibers = count ? `${count.fibers}/${count.fields}` : s.method === "TEM" ? NONE : "Not counted yet";
    const r = results.get(s.id);
    let result: string;
    if (!r) result = NONE;
    else if (r.kind === "result" || r.kind === "blank") result = r.text;
    else if (r.kind === "waiting") result = s.method === "TEM" ? "TEM: from the lab" : "Not counted yet";
    else {
      result = "Not worked out";
      comments.push(`${s.code}: ${r.text}`);
    }

    if (s.purpose === "blank") return [s.code, s.location, s.sampleType, NONE, NONE, NONE, NONE, NONE, fibers, result];
    const flows = s.flowPreLpm === null ? NONE : s.flowPostLpm === null ? `${flow(s.flowPreLpm)} / not recorded` : `${flow(s.flowPreLpm)} / ${flow(s.flowPostLpm)}`;
    if (!s.startedAt || !s.stoppedAt || s.flowPreLpm === null || s.flowPostLpm === null) {
      return [s.code, s.location, s.sampleType, flows, s.startedAt ? "Recorded" : "Not recorded", s.stoppedAt ? "Recorded" : "Not recorded", NONE, NONE, fibers, result];
    }
    try {
      const run = sampleRun({ startedAt: s.startedAt, stoppedAt: s.stoppedAt, utcOffsetMinutes: s.utcOffsetMinutes, flowPreLpm: s.flowPreLpm, flowPostLpm: s.flowPostLpm });
      if (run.driftNote) comments.push(`${s.code}: ${run.driftNote}`);
      return [s.code, s.location, s.sampleType, flows, run.startClock, run.stopClock, String(run.minutes), litres(run.litres), fibers, result];
    } catch (e) {
      comments.push(`${s.code}: minutes couldn't be worked out (${e instanceof Error ? e.message : String(e)}).`);
      return [s.code, s.location, s.sampleType, flows, NONE, NONE, NONE, NONE, fibers, result];
    }
  });

  return {
    title: "Asbestos Monitoring Data Sheet",
    header: input.header,
    rows,
    comments,
    key: input.sampleTypes.map((t) => [t.code, t.label]),
  };
}
