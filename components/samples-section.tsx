// "Air samples" on a visit: every sample with its ID, type and place; running
// ones with Stop pump; stopped ones with their minutes and litres, their fiber
// count and f/cc, and how each was worked out; final clearance per work area;
// flags for the reviewer in plain words.
import Link from "next/link";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { sampleRun } from "@/lib/calc/sample-run";
import { isRunning, sampleFlags } from "@/lib/checks/samples";
import { newestCounts, visitResults } from "@/lib/calc/sample-result";
import type { Need } from "@/lib/checks/minimums";
import type { AirSample, SampleCount } from "@/lib/db/samples";
import { workerLabel } from "@/lib/checks/worker";
import type { JobWorker } from "@/lib/db/workers";
import { ClearanceVerdicts } from "@/components/clearance-verdicts";
import { CountHistory } from "@/components/count-history";
import { ResultLine } from "@/components/result-line";
import { CountSampleForm } from "@/components/count-sample-form";
import { StopSampleForm } from "@/components/stop-sample-form";

function Status({ s }: { s: AirSample }) {
  if (s.purpose === "blank") return <span className={styles.muted}>Field blank (no pump)</span>;
  if (isRunning(s) || s.stoppedAt === null || s.startedAt === null || s.flowPreLpm === null || s.flowPostLpm === null) {
    return (
      <span>
        ● Running since <LocalTime iso={s.startedAt ?? ""} /> at {s.flowPreLpm?.toFixed(1)} LPM
      </span>
    );
  }
  const run = workedOut(s.startedAt, s.stoppedAt, s.utcOffsetMinutes, s.flowPreLpm, s.flowPostLpm);
  // e.g. stopped after midnight: never guessed, shown for the reviewer.
  if ("problem" in run) return <Flag kind="review">Minutes couldn&apos;t be worked out: {run.problem}</Flag>;
  return (
    <>
      <span>✓ {run.working}</span>
      {run.driftNote && <Flag kind="review">{run.driftNote}</Flag>}
    </>
  );
}

function WorkerOf({ workerId, workers }: { workerId: string; workers: JobWorker[] }) {
  const w = workers.find((x) => x.id === workerId);
  if (!w) return <span>Worker: not found</span>;
  return (
    <span>
      Worker: {workerLabel(w)}
      {w.identityDeletedAt ? " (identity deleted)" : ""}
    </span>
  );
}

function workedOut(startedAt: string, stoppedAt: string, utcOffsetMinutes: number, flowPreLpm: number, flowPostLpm: number) {
  try {
    return sampleRun({ startedAt, stoppedAt, utcOffsetMinutes, flowPreLpm, flowPostLpm });
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * stop: "live" on the tech's own open visit (Stop pump taps the time); "later"
 * on their own checked-out visit (a pump left running: the stop time is entered
 * later with a reason); null for anyone else (read-only). newHref: Start a sample.
 * counts: every fiber count, by sample. needs: clearance samples needed, by work area. canCount: the viewer may enter counts
 * (the tech who took the samples, or the firm's reviewer or admin).
 */
export function SamplesSection(props: {
  firmId: string;
  visitId: string;
  newHref: string | null;
  samples: AirSample[];
  stop: "live" | "later" | null;
  counts: Map<string, SampleCount[]>;
  needs: Map<string, Need>;
  /** The job's workers (initials and number only), for personal and excursion samples. */
  workers: JobWorker[];
  canCount: boolean;
}) {
  const { samples, counts } = props;
  const running = samples.filter(isRunning).length;
  const newest = newestCounts(counts);
  const results = visitResults(samples, newest);

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>
        Air samples · {samples.length} today{running > 0 ? ` · ${running} running` : ""}
      </h2>
      {samples.length === 0 && <p className={styles.muted}>No samples yet.</p>}
      {props.canCount && props.stop === "live" && samples.some((s) => s.method === "PCM" && !isRunning(s)) && (
        <p className={styles.muted} style={{ margin: 0 }}>
          Fiber counts don&apos;t have to be done on site: enter them now, or later from the visit record.
        </p>
      )}
      <ClearanceVerdicts samples={samples} results={results} needs={props.needs} />
      <ul className={styles.list} style={{ gap: 10 }}>
        {samples.map((s) => (
          <li key={s.id} className={styles.itemCard}>
            <div className={styles.headerRow}>
              <strong>{s.code}</strong>
              <span>
                {s.sampleType} · {s.method}
              </span>
            </div>
            <span className={styles.muted}>
              {s.workArea} · {s.location}
            </span>
            {s.workerId && <WorkerOf workerId={s.workerId} workers={props.workers} />}
            <Status s={s} />
            {sampleFlags(s).map((flag) => (
              <Flag key={flag.text} kind="review">
                {flag.text}
              </Flag>
            ))}
            {!isRunning(s) && <ResultLine result={results.get(s.id)} />}
            <CountHistory counts={counts.get(s.id) ?? []} />
            {props.canCount && s.method === "PCM" && !isRunning(s) && (
              <CountSampleForm firmId={props.firmId} visitId={props.visitId} sampleId={s.id} code={s.code} countIds={(counts.get(s.id) ?? []).map((c) => c.id)} />
            )}
            {props.stop && isRunning(s) && (
              <StopSampleForm firmId={props.firmId} visitId={props.visitId} sampleId={s.id} code={s.code} afterCheckout={props.stop === "later"} />
            )}
          </li>
        ))}
      </ul>
      {props.newHref && (
        <Link href={props.newHref} className={`${styles.secondary} ${f.buttonLink}`}>
          Start a sample
        </Link>
      )}
    </section>
  );
}
