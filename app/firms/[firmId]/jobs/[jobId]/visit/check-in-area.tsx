"use client";
// Before check-in: the Check in button. After a check-in tapped with no signal
// (offline step A), the check-in waits on the phone and this shows it, with the
// log box and check-out (they wait too). Morning setup, samples and photos open
// once the check-in is sent: they need what's saved on the server.
import { useContext, useState } from "react";
import { AfterCheckOut } from "@/components/after-check-out";
import { BottomBar } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { WaitingPanel } from "@/components/waiting-panel";
import { timeOf } from "@/lib/db/outbox";
import { useWaitingList, WaitingUser } from "@/lib/db/outbox-store";
import { CheckInButton } from "./check-in-button";
import { CheckOutForm } from "./checkout-form";
import { NoteForm } from "./note-form";

export function CheckInArea({ firmId, jobId }: { firmId: string; jobId: string }) {
  const userId = useContext(WaitingUser);
  const list = useWaitingList();
  const waitingIn = list.find(
    (w) => w.userId === userId && w.refused === null && w.request.type === "check-in" && w.request.jobId === jobId && w.firmId === firmId,
  );
  // Once sent, the check-in leaves the list before the page has reloaded its data: keep
  // showing this visit meanwhile (no second Check in button; a waiting check-out still
  // goes on to visit details). Not if the server turned the check-in down.
  const [held, setHeld] = useState<string | null>(null);
  if (waitingIn && waitingIn.request.visitId !== held) setHeld(waitingIn.request.visitId);
  const refusedHeld = held !== null && list.some((w) => w.key === `check-in:${held}` && w.refused !== null);
  const visitId = waitingIn?.request.visitId ?? (refusedHeld ? null : held);

  if (!visitId) {
    return (
      <>
        <WaitingPanel />
        <p style={{ margin: 0 }}>Tap when you arrive.</p>
        <BottomBar>
          <CheckInButton firmId={firmId} jobId={jobId} />
        </BottomBar>
      </>
    );
  }

  return (
    <>
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Today</h2>
        {waitingIn ? (
          <>
            <p style={{ margin: 0 }}>
              Checked in at <strong><LocalTime iso={timeOf(waitingIn)} /></strong>
            </p>
            <Flag kind="waiting" role="status">
              Your check-in is kept on this phone, not saved yet. It&apos;s sent by itself when signal comes back. Until then you can add to the log
              and check out; morning setup, samples and photos open once it&apos;s sent.
            </Flag>
          </>
        ) : (
          <Flag kind="ok" role="status">
            Check-in saved. Loading today&apos;s visit…
          </Flag>
        )}
      </section>
      <WaitingPanel />
      <AfterCheckOut firmId={firmId} jobId={jobId} visitId={visitId} />
      <NoteForm firmId={firmId} visitId={visitId} />
      <CheckOutForm firmId={firmId} jobId={jobId} visitId={visitId} />
    </>
  );
}
