"use client";
// Samples started with no signal (offline step A): kept on this phone until sent.
// The sample ID (MMDDYY-NN) is given by the database when the start is sent, so it
// isn't known yet; the pump can still be stopped (that waits too, after the start).
import { useContext } from "react";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import { StopSampleForm } from "@/components/stop-sample-form";
import styles from "@/components/ui.module.css";
import { describe, timeOf } from "@/lib/db/outbox";
import { useWaitingList, WaitingUser } from "@/lib/db/outbox-store";

export function WaitingSamples({ firmId, visitId }: { firmId: string; visitId: string }) {
  const userId = useContext(WaitingUser);
  const started = useWaitingList().flatMap((w) =>
    w.userId === userId && w.refused === null && w.request.type === "start-sample" && w.request.visitId === visitId ? [{ w, r: w.request }] : [],
  );
  if (started.length === 0) return null;
  return (
    <section className={`${styles.card} ${styles.stack}`} aria-label="Samples waiting to send">
      <h2 className={styles.h2}>Samples waiting to send</h2>
      {started.map(({ w, r }) => (
        <div key={r.sampleId} className={styles.stack}>
          <Flag kind="waiting" role="status">
            <strong>{describe(r)}</strong> · started <LocalTime iso={timeOf(w)} />. Kept on this phone, not saved yet. The sample ID comes when
            it&apos;s sent: label the cassette then.
          </Flag>
          {r.flowPre !== null && <StopSampleForm firmId={firmId} visitId={visitId} sampleId={r.sampleId} code="(ID when sent)" />}
        </div>
      ))}
    </section>
  );
}
