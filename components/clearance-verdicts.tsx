// Final clearance for each work area that has clearance samples: passes only
// with enough samples for the containment size and every result below 0.01
// f/cc (lib/calc/sample-result.ts); otherwise a flag or what's still to come.
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { clearanceVerdict, type SampleForResult, type SampleResult } from "@/lib/calc/sample-result";

export function ClearanceVerdicts(props: { samples: SampleForResult[]; results: Map<string, SampleResult>; sizes: Map<string, number> }) {
  const fc = props.samples.filter((s) => s.purpose === "clearance");
  const areas = [...new Set(fc.map((s) => s.workArea))];
  return (
    <>
      {areas.map((area) => {
        const v = clearanceVerdict(
          fc.filter((s) => s.workArea === area),
          props.results,
          props.sizes.get(area) ?? null,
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
