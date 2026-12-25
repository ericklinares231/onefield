"use client";
// "Show worker names" on the daily report preview (reviewer and admin): the
// names and SSN last 4 of the workers on this visit's personal and excursion
// samples. Each tap is logged. Nothing is kept on the device: closing hides them.
import { useState, useTransition } from "react";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { type RevealedWorker, revealVisitWorkers } from "./actions";
import { LoadingMark } from "@/components/loading-mark";

export function RevealWorkers(props: { firmId: string; jobId: string; visitId: string }) {
  const [workers, setWorkers] = useState<RevealedWorker[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();

  function show() {
    setProblem(null);
    start(async () => {
      const r = await revealVisitWorkers(props.firmId, props.jobId, props.visitId);
      if (r.ok) setWorkers(r.workers);
      else setProblem(r.message);
    });
  }

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Workers on personal samples</h2>
      {workers === null ? (
        <>
          <p className={styles.muted}>Names and SSN last 4 are hidden. Showing them is logged (who and when).</p>
          <button type="button" onClick={show} disabled={busy} className={styles.secondary}>
            {busy ? <><LoadingMark />Loading…</> : "Show worker names"}
          </button>
        </>
      ) : (
        <>
          <ul className={styles.list}>
            {workers.map((w) => (
              <li key={w.label}>
                <strong>{w.label}</strong>: {"note" in w ? w.note : `${w.name}, SSN last 4 ${w.last4}`}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setWorkers(null)} className={styles.secondary}>
            Hide worker names
          </button>
        </>
      )}
      {problem && <Flag kind="error">{problem}</Flag>}
    </section>
  );
}
