// How a sample's fiber-count result, its count history and each work area's
// final clearance are shown (worked out in lib/calc/sample-result.ts).
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { clearanceVerdict, type SampleForResult, type SampleResult } from "@/lib/calc/sample-result";
import type { SampleCount } from "@/lib/db/samples";

/** One sample's result: f/cc with the working, a blank's NFO, or what's missing. */
export function ResultLine({ result }: { result: SampleResult | undefined }) {
  if (!result) return null;
  if (result.kind === "waiting") return <span className={styles.muted}>{result.text}</span>;
  if (result.kind === "problem") return <Flag kind="review">{result.text}</Flag>;
  if (result.kind === "blank") return <strong>Field blank: {result.text}</strong>;
  return (
    <>
      <strong>Result: {result.text} f/cc</strong>
      <span className={styles.muted}>{result.working}</span>
      {result.overLimit && <Flag kind="review">At or above 0.01 f/cc.</Flag>}
    </>
  );
}

/** Shown once a sample has been counted more than once: every count, oldest first. */
export function CountHistory({ counts }: { counts: SampleCount[] }) {
  if (counts.length < 2) return null;
  return (
    <Flag kind="review">
      Counted {counts.length} times; the newest is used.
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        {counts.map((c) => (
          <li key={c.id}>
            <LocalTime iso={c.savedAt} withDate />: {c.fibers} / {c.fields} fields, by {c.by}
            {c.recountReason ? ` (${c.recountReason})` : ""}
          </li>
        ))}
      </ul>
    </Flag>
  );
}

/** Final clearance for each work area that has clearance samples. */
export function ClearanceVerdicts({ samples, results }: { samples: SampleForResult[]; results: Map<string, SampleResult> }) {
  const areas = [...new Set(samples.filter((s) => s.purpose === "clearance").map((s) => s.workArea))];
  if (areas.length === 0) return null;
  return (
    <>
      {areas.map((area) => {
        const v = clearanceVerdict(
          samples.filter((s) => s.purpose === "clearance" && s.workArea === area),
          results,
        );
        if (v.kind === "passes") {
          return (
            <Flag key={area} kind="ok">
              Final clearance, {area}: all {v.samples} samples below 0.01 f/cc.
            </Flag>
          );
        }
        if (v.kind === "fails") {
          return (
            <Flag key={area} kind="review">
              Final clearance, {area}: not met. At or above 0.01 f/cc: {v.over.join(", ")}.
            </Flag>
          );
        }
        return (
          <p key={area} className={styles.muted} style={{ margin: 0 }}>
            Final clearance, {area}: {v.text}
          </p>
        );
      })}
    </>
  );
}
