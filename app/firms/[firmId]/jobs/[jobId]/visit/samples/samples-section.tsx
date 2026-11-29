// "Air samples" on today's visit: every sample with its ID, type and place;
// running ones with Stop pump; stopped ones with their minutes and litres and
// how they were worked out; flags for the reviewer in plain words.
import Link from "next/link";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { sampleRun } from "@/lib/calc/sample-run";
import { sampleFlags } from "@/lib/checks/samples";
import type { AirSample } from "@/lib/db/samples";
import { StopSampleForm } from "./stop-sample-form";

function Status({ s }: { s: AirSample }) {
  if (s.purpose === "blank") return <span className={styles.muted}>Field blank (no pump)</span>;
  if (!s.stoppedAt || s.startedAt === null || s.flowPreLpm === null || s.flowPostLpm === null) {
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
      {run.drift.flagged && (
        <Flag kind="review">
          Flow changed {Math.round(run.drift.change * 100)}% ({s.flowPreLpm.toFixed(1)} → {s.flowPostLpm.toFixed(1)} LPM), over the 5% limit.
        </Flag>
      )}
    </>
  );
}

function workedOut(startedAt: string, stoppedAt: string, utcOffsetMinutes: number, flowPreLpm: number, flowPostLpm: number) {
  try {
    return sampleRun({ startedAt, stoppedAt, utcOffsetMinutes, flowPreLpm, flowPostLpm });
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
}

/** `open`: the tech's own visit, still open (Start a sample and Stop pump shown); otherwise read-only. */
export function SamplesSection(props: { firmId: string; visitId: string; newHref: string | null; samples: AirSample[]; open: boolean }) {
  const { samples } = props;
  const running = samples.filter((s) => s.purpose !== "blank" && !s.stoppedAt).length;

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>
        Air samples · {samples.length} today{running > 0 ? ` · ${running} running` : ""}
      </h2>
      {samples.length === 0 && <p className={styles.muted}>No samples yet.</p>}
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
            <Status s={s} />
            {sampleFlags(s).map((flag) => (
              <Flag key={flag.text} kind="review">
                {flag.text}
              </Flag>
            ))}
            {props.open && s.purpose !== "blank" && !s.stoppedAt && <StopSampleForm firmId={props.firmId} visitId={props.visitId} sampleId={s.id} code={s.code} />}
          </li>
        ))}
      </ul>
      {props.open && props.newHref && (
        <Link href={props.newHref} className={`${styles.secondary} ${f.buttonLink}`}>
          Start a sample
        </Link>
      )}
    </section>
  );
}
