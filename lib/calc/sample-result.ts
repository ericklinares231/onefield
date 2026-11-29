// Each sample's result on a visit, worked out from the newest fiber count,
// its litres (sample-run.ts) and the visit's field blanks (fcc.ts). Never a
// guess: a missing blank count, missing count or impossible time gives no
// number, only what's missing. Clearance per work area comes from the results.
import { blankDensity, blankText, CLEARANCE_LIMIT_FCC, type Count, EFFECTIVE_FILTER_AREA_MM2, FIELD_AREA_MM2, fibersPerCc, resultText } from "./fcc";
import { sampleRun } from "./sample-run";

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
  | { kind: "result"; fcc: number; text: string; working: string; overLimit: boolean }
  /** A counted field blank: "NFO" or its count. */
  | { kind: "blank"; text: string }
  /** Nothing to show yet, and why (not a problem). */
  | { kind: "waiting"; text: string }
  /** Counted, but no f/cc can be worked out: the reviewer must look. */
  | { kind: "problem"; text: string };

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
  const working =
    `(${n(count.fibers)} ÷ ${count.fields} − ${n(blank.density, 4)} blank) × ${EFFECTIVE_FILTER_AREA_MM2} ÷ ` +
    `(${FIELD_AREA_MM2} × ${n(litres)} L × 1,000) = ${fcc.toFixed(4)} f/cc`;
  return { kind: "result", fcc, text: resultText(fcc), working, overLimit: fcc >= CLEARANCE_LIMIT_FCC };
}

export type ClearanceVerdict =
  | { kind: "passes"; samples: number }
  | { kind: "fails"; over: string[] }
  | { kind: "waiting"; text: string };

/** One work area's final clearance from its FC samples' results. */
export function clearanceVerdict(fc: SampleForResult[], results: Map<string, SampleResult>): ClearanceVerdict {
  if (fc.length === 0) return { kind: "waiting", text: "No clearance samples yet." };
  const over = fc.filter((s) => {
    const r = results.get(s.id);
    return r?.kind === "result" && r.overLimit;
  });
  // A sample over the limit fails the clearance whatever the others show.
  if (over.length > 0) return { kind: "fails", over: over.map((s) => s.code) };
  const done = fc.filter((s) => results.get(s.id)?.kind === "result").length;
  if (done < fc.length) return { kind: "waiting", text: `${done} of ${fc.length} clearance samples have a result.` };
  return { kind: "passes", samples: fc.length };
}
