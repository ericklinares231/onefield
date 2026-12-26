// Each sample's result on a visit, worked out from the newest fiber count,
// its litres (sample-run.ts) and the visit's field blanks (fcc.ts). Never a
// guess: a missing blank count, missing count or impossible time gives no
// number, only what's missing. Clearance per work area comes from the results.
import { blankDensity, blankText, CLEARANCE_LIMIT_FCC, type Count, EFFECTIVE_FILTER_AREA_MM2, FIELD_AREA_MM2, fibersPerCc, resultText } from "./fcc";
import { sampleRun } from "./sample-run";
import type { Need } from "@/lib/checks/minimums";

export type SampleForResult = {
  id: string;
  code: string;
  workArea: string;
  purpose: "blank" | "background" | "area" | "inside" | "personal" | "excursion" | "clearance";
  method: "PCM" | "TEM";
  utcOffsetMinutes: number;
  startedAt: string | null;
  stoppedAt: string | null;
  flowPreLpm: number | null;
  flowPostLpm: number | null;
};

export type SampleResult =
  /** A worked-out f/cc. */
  | { kind: "result"; fcc: number; text: string; working: string; overLimit: boolean; belowBlank: boolean }
  /** A counted field blank: "NFO" or its count. */
  | { kind: "blank"; text: string }
  /** Nothing to show yet, and why (not a problem). */
  | { kind: "waiting"; text: string }
  /** Counted, but no f/cc can be worked out: the reviewer must look. */
  | { kind: "problem"; text: string };

/** The newest count of each sample (counts are kept oldest first; a recount replaces the result). */
export function newestCounts<T>(counts: Map<string, T[]>): Map<string, T> {
  const out = new Map<string, T>();
  for (const [id, list] of counts) if (list.length) out.set(id, list[list.length - 1]);
  return out;
}

const n = (x: number, digits = 1) => Number(x.toFixed(digits)).toLocaleString("en-US");

/** Results for every sample on one visit. counts: the newest count per sample id. */
export function visitResults(samples: SampleForResult[], counts: Map<string, Count>): Map<string, SampleResult> {
  const blanks = samples.filter((s) => s.purpose === "blank" && s.method === "PCM");
  const counted = blanks.map((b) => counts.get(b.id)).filter((c): c is Count => c !== undefined);
  let blank: { density: number } | { problem: string };
  if (blanks.length === 0) blank = { problem: "No PCM field blank was taken on this visit, so the blank can't be subtracted." };
  else if (counted.length < blanks.length) blank = { problem: `Count the field blank first (${counted.length} of ${blanks.length} counted).` };
  else blank = { density: blankDensity(counted) };

  const out = new Map<string, SampleResult>();
  for (const s of samples) out.set(s.id, resultOf(s, counts.get(s.id), blank));
  return out;
}

function resultOf(s: SampleForResult, count: Count | undefined, blank: { density: number } | { problem: string }): SampleResult {
  if (s.method !== "PCM") return { kind: "waiting", text: "TEM: the result comes from the lab." };
  if (s.purpose === "blank") return count ? { kind: "blank", text: blankText(count) } : { kind: "waiting", text: "Not counted yet." };
  if (s.stoppedAt === null) return { kind: "waiting", text: "Count it after the pump is stopped." };
  if (!count) return { kind: "waiting", text: "Not counted yet." };
  if ("problem" in blank) return { kind: "problem", text: `${count.fibers} fibers / ${count.fields} fields counted. ${blank.problem}` };
  if (s.startedAt === null || s.flowPreLpm === null || s.flowPostLpm === null) {
    return { kind: "problem", text: "The sample's times or flows are missing, so the volume can't be worked out." };
  }
  let litres: number;
  try {
    litres = sampleRun({ startedAt: s.startedAt, stoppedAt: s.stoppedAt, utcOffsetMinutes: s.utcOffsetMinutes, flowPreLpm: s.flowPreLpm, flowPostLpm: s.flowPostLpm }).litres;
  } catch (e) {
    return { kind: "problem", text: `The volume can't be worked out: ${e instanceof Error ? e.message : String(e)}` };
  }
  const fcc = fibersPerCc(count, blank.density, litres);
  // Fewer fibers per field than the blank: never a negative concentration on screen.
  // Equal to the blank (0 fibers on a clean blank, the usual clean result) is not fewer:
  // it's 0 f/cc, "<0.01" (Job F replay, 2026-12-25: a clean 0/100 was flagged).
  // Fibers per field compared directly (3/200 against a 1.5/100 blank is equal, not a
  // rounding remainder below zero).
  const belowBlank = count.fibers * 1_000_000 < Math.round(blank.density * count.fields * 1_000_000);
  const working =
    `(${n(count.fibers)} ÷ ${count.fields} − ${n(blank.density, 4)} blank) × ${EFFECTIVE_FILTER_AREA_MM2} ÷ ` +
    `(${FIELD_AREA_MM2} × ${n(litres)} L × 1,000) = ${belowBlank ? "0 or less (below the field blank)" : `${fcc.toFixed(4)} f/cc`}`;
  // The 0.01 f/cc re-occupancy level isn't a worker-exposure limit: personal and
  // excursion samples aren't flagged against it.
  const limited = s.purpose !== "personal" && s.purpose !== "excursion";
  return { kind: "result", fcc, text: resultText(fcc), working, overLimit: limited && fcc >= CLEARANCE_LIMIT_FCC, belowBlank };
}

export type ClearanceVerdict =
  /** Enough samples for the size, every one counted by PCM and below 0.01 f/cc. */
  | { kind: "passes"; samples: number; minimum: number }
  /** A sample at or above 0.01 f/cc: not met, whatever the others show. */
  | { kind: "fails"; over: string[] }
  /** Something the reviewer must look at (too few samples, no size, no result). */
  | { kind: "flag"; text: string }
  /** Still to come (counts, lab results). */
  | { kind: "waiting"; text: string };

/**
 * One work area's final clearance from its FC samples' results and the number
 * of samples it needs today (lib/checks/minimums.ts: by containment size, or
 * as changed on site).
 */
export function clearanceVerdict(fc: SampleForResult[], results: Map<string, SampleResult>, need: Need): ClearanceVerdict {
  if (fc.length === 0) return { kind: "waiting", text: "No clearance samples yet." };
  const resultOfSample = (s: SampleForResult) => results.get(s.id);
  const over = fc.filter((s) => {
    const r = resultOfSample(s);
    return r?.kind === "result" && r.overLimit;
  });
  if (over.length > 0) return { kind: "fails", over: over.map((s) => s.code) };
  if ("problem" in need) return { kind: "flag", text: need.problem };
  const needText = `${need.count} needed (${need.why})`;
  if (fc.length < need.count) return { kind: "flag", text: `${fc.length} clearance ${fc.length === 1 ? "sample" : "samples"} taken; ${needText}.` };
  const problems = fc.filter((s) => resultOfSample(s)?.kind === "problem").length;
  if (problems > 0) return { kind: "flag", text: `${problems} of ${fc.length} clearance samples have no result: see the flag on each.` };
  const tem = fc.filter((s) => s.method === "TEM").length;
  const pcm = fc.length - tem;
  const done = fc.filter((s) => resultOfSample(s)?.kind === "result").length;
  if (done < pcm) return { kind: "waiting", text: `${done} of ${pcm} PCM clearance samples counted; ${needText}.` };
  if (tem > 0) return { kind: "waiting", text: `PCM results below 0.01 f/cc; ${tem} TEM ${tem === 1 ? "sample's result comes" : "samples' results come"} from the lab.` };
  return { kind: "passes", samples: fc.length, minimum: need.count };
}
