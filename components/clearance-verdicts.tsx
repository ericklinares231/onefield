// Final clearance for each work area that has clearance samples: passes only
// with the samples it needs today (by containment size, or as changed on site)
// and every result below 0.01 f/cc (lib/calc/sample-result.ts); otherwise a
// flag or what's still to come.
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { clearanceVerdict, type SampleForResult, type SampleResult } from "@/lib/calc/sample-result";
import type { Need } from "@/lib/checks/minimums";

export function ClearanceVerdicts(props: { samples: SampleForResult[]; results: Map<string, SampleResult>; needs: Map<string, Need> }) {
  const fc = props.samples.filter((s) => s.purpose === "clearance");
  const areas = [...new Set(fc.map((s) => s.workArea))];
  return (
    <>
      {areas.map((area) => {
        const v = clearanceVerdict(
          fc.filter((s) => s.workArea === area),
          props.results,
          props.needs.get(area) ?? { problem: "The number of clearance samples needed couldn't be worked out." },
        );
        const label = `Final clearance, ${area}:`;
        if (v.kind === "passes") {
          return (
            <Flag key={area} kind="ok">
              {label} all {v.samples} samples below 0.01 f/cc ({v.minimum} needed).
            </Flag>
          );
        }
        if (v.kind === "fails") {
          return (
            <Flag key={area} kind="review">
              {label} not met. At or above 0.01 f/cc: {v.over.join(", ")}.
            </Flag>
          );
        }
        if (v.kind === "flag") {
          return (
            <Flag key={area} kind="review">
              {label} {v.text}
            </Flag>
          );
        }
        return (
          <p key={area} className={styles.muted} style={{ margin: 0 }}>
            {label} {v.text}
          </p>
        );
      })}
    </>
  );
}
