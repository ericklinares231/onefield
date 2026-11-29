// One sample's fiber-count result: f/cc with the working, a field blank's NFO,
// or what's missing (worked out in lib/calc/sample-result.ts).
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import type { SampleResult } from "@/lib/calc/sample-result";

export function ResultLine({ result }: { result: SampleResult | undefined }) {
  if (!result) return null;
  if (result.kind === "waiting") return <span className={styles.muted}>{result.text}</span>;
  if (result.kind === "problem") return <Flag kind="review">{result.text}</Flag>;
  if (result.kind === "blank") return <strong>Field blank: {result.text}</strong>;
  return (
    <>
      <strong>Result: {result.text} f/cc</strong>
      <span className={styles.muted}>{result.working}</span>
      {result.belowBlank && <Flag kind="review">Fewer fibers per field than the field blank. Check the counts.</Flag>}
      {result.overLimit && <Flag kind="review">At or above 0.01 f/cc.</Flag>}
    </>
  );
}
