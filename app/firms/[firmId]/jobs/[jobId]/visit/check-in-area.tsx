"use client";
// Before check-in: the Check in button. After a check-in tapped with no signal
// (offline step A), the check-in waits on the phone and this shows it, with the
// log box and check-out (they wait too). Morning setup, samples and photos open
// once the check-in is sent: they need what's saved on the server.
import { useContext } from "react";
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
  const waitingIn = useWaitingList().find(
    (w) => w.userId === userId && w.refused === null && w.request.type === "check-in" && w.request.jobId === jobId && w.firmId === firmId,
  );

  if (!waitingIn) {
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

  const visitId = waitingIn.request.visitId;
  return (
    <>
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Today</h2>
        <p style={{ margin: 0 }}>
          Checked in at <strong><LocalTime iso={timeOf(waitingIn.request)} /></strong>
        </p>
        <Flag kind="waiting" role="status">
          Your check-in is kept on this phone, not saved yet. It&apos;s sent by itself when signal comes back. Until then you can add to the log and
          check out; morning setup, samples and photos open once it&apos;s sent.
        </Flag>
      </section>
      <WaitingPanel />
      <NoteForm firmId={firmId} visitId={visitId} />
      <CheckOutForm firmId={firmId} jobId={jobId} visitId={visitId} />
    </>
  );
}
