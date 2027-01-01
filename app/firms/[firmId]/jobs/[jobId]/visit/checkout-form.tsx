"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import { isHeld, timeOf } from "@/lib/db/outbox";
import { useWaitingList } from "@/lib/db/outbox-store";
import styles from "@/components/ui.module.css";
import { clearAllDrafts } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { EnteredLaterFields, enteredLaterFrom, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import { FixProblem, useProblem } from "@/components/fix-problem";
import { OPEN_CHECKOUT_EVENT } from "@/components/visit-quick-actions";

/** Check out now, or "I left earlier" with the time and a reason. */
/** `running`: samples still running; check-out warns (pumps can't be stopped from the phone after it). */
/** `shortfalls`: sampling minimums not met (warned, never blocking). */
export function CheckOutForm(props: { firmId: string; jobId: string; visitId: string; running?: number; shortfalls?: string[] }) {
  const { firmId, jobId, visitId, running = 0, shortfalls = [] } = props;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const [open, setOpen] = useState(false);
  const [later, setLater] = useState(NOT_LATER);
  const section = useRef<HTMLElement>(null);
  // The quick-action "Check out" opens this step and brings it into view.
  useEffect(() => {
    const show = () => {
      setOpen(true);
      // Already open: bring it back into view (opening scrolls by itself).
      section.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    window.addEventListener(OPEN_CHECKOUT_EVENT, show);
    return () => window.removeEventListener(OPEN_CHECKOUT_EVENT, show);
  }, []);
  useEffect(() => {
    if (open) section.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [open]);
  const [problem, setProblem] = useProblem();
  // A check-out kept on this phone with no signal (offline step A): once it's sent,
  // on to visit details as usual.
  const list = useWaitingList();
  const waitingOut = list.find((w) => w.key === `check-out:${visitId}`);
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (waitingOut && waitingOut.refused === null) wasWaiting.current = true;
    else if (wasWaiting.current) {
      wasWaiting.current = false;
      if (!waitingOut) {
        void clearAllDrafts();
        router.push(`/firms/${firmId}/jobs/${jobId}/visits/${visitId}/details?after=checkout`);
      }
    }
  }, [waitingOut, firmId, jobId, visitId, router]);

  const done = () => {
    // The visit is closed: nothing typed on this phone needs keeping now.
    void clearAllDrafts();
    // End of day, step 2 of 2: the visit details for the daily report.
    router.push(`/firms/${firmId}/jobs/${jobId}/visits/${visitId}/details?after=checkout`);
  };

  async function checkOut() {
    setProblem(null);
    const enteredLater = enteredLaterFrom(later, "Enter the time you left.", "Say why the time is entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
    if ((await save.run({ type: "check-out", visitId, tappedAt: new Date().toISOString(), enteredLater })) === "saved") done();
  }

  if (waitingOut && waitingOut.refused === null) {
    return (
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>End of day · step 1 of 2: check out</h2>
        <Flag kind="waiting" role="status">
          Checked out at <LocalTime iso={timeOf(waitingOut)} />: kept on this phone, not saved yet.{" "}
          {isHeld(list, waitingOut)
            ? "Some of morning setup wasn't saved: under Waiting to send, try it again or remove it. Then the check-out is sent."
            : "It's sent by itself when signal comes back; then visit details."}
        </Flag>
      </section>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={styles.secondary}>
        End of day: check out…
      </button>
    );
  }

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";

  return (
    <section ref={section} className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>End of day · step 1 of 2: check out</h2>
      <p className={styles.muted}>After check-out, no more log entries. Next: visit details.</p>
      {running > 0 && (
        <Flag kind="review">
          {running === 1 ? "1 sample is" : `${running} samples are`} still running. Stop {running === 1 ? "it" : "them"} under Air samples
          before checking out; after check-out they can&apos;t be stopped from the phone.
        </Flag>
      )}
      {shortfalls.length > 0 && (
        <Flag kind="review">
          Short on samples (you can still check out):
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {shortfalls.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Flag>
      )}
      <EnteredLaterFields
        id="out"
        value={later}
        onChange={setLater}
        disabled={busy || failed}
        checkboxLabel="I already left and forgot to check out"
        timeLabel="Time you left"
        reasonPlaceholder="e.g. Forgot to tap Check out"
      />
      <FixProblem problem={problem} />
      {save.state.status === "failed" ? (
        <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok === "saved" && done())} onEdit={save.reset} />
      ) : (
        <>
          <button type="button" onClick={checkOut} disabled={busy} className={styles.primary}>
            {busy ? "Saving…" : later.earlier ? "Save check-out time" : "Check out now"}
          </button>
          <button type="button" onClick={() => setOpen(false)} disabled={busy} className={styles.secondary}>
            Cancel
          </button>
        </>
      )}
    </section>
  );
}
