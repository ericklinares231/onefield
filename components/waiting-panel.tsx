"use client";
// "Waiting to send": the live taps kept on this phone with no signal (offline step
// A), oldest first, each with its tap time. Never shown as saved. "Send now" tries
// straight away; an entry the server turned down shows why, with what was typed,
// and stays until the tech taps Try again or removes it (a second tap confirms).
import { useContext, useState } from "react";
import { Flag, FlagWithActions } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { setupDetails } from "@/lib/checks/setup-details";
import { describe, heldKeys, isSetupRequest, removeWaiting, retryWaiting, timeOf, type Waiting } from "@/lib/db/outbox";
import { phoneStore, sendWaiting, useWaitingList, WaitingUser } from "@/lib/db/outbox-store";

/** An authorization the server turned down, or that can't go because what it builds on was. */
const authorizes = (w: Waiting) => (w.request.type === "save-inspection" || w.request.type === "save-recheck") && w.request.workAuthorized;

/** Everything the tech entered in a setup step that wasn't saved, so it can be entered again. */
function Details({ w, nameOf }: { w: Waiting; nameOf?: (materialId: string) => string | undefined }) {
  if (!isSetupRequest(w.request)) return null;
  return (
    <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
      {setupDetails(w.request, nameOf).map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/**
 * `onlyNotSaved`: on a step's own screen, shown only when something was turned down.
 * `nameOf`: names a material picked from the job's list, where the screen has it.
 */
export function WaitingPanel({ onlyNotSaved = false, nameOf }: { onlyNotSaved?: boolean; nameOf?: (materialId: string) => string | undefined }) {
  const userId = useContext(WaitingUser);
  const all = useWaitingList();
  const [sending, setSending] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const mine = all.filter((w) => w.userId === userId);
  if (!userId || mine.length === 0) return null;
  const heldNow = heldKeys(all, userId);
  const waiting = mine.filter((w) => w.refused === null && !heldNow.has(w.key));
  const held = mine.filter((w) => heldNow.has(w.key));
  const refused = mine.filter((w) => w.refused !== null);
  if (onlyNotSaved && refused.length === 0) return null;

  async function sendNow() {
    if (!userId) return;
    setSending(true);
    await sendWaiting(userId);
    setSending(false);
  }

  return (
    <section className={`${styles.card} ${styles.stack}`} aria-label="Waiting to send">
      <h2 className={styles.h2}>Waiting to send</h2>
      {waiting.length > 0 && (
        <>
          <Flag kind="waiting" role="status">
            {waiting.length === 1 ? "1 entry is" : `${waiting.length} entries are`} kept on this phone, not saved yet. They&apos;re sent by
            themselves, in order, when signal comes back, with the times you tapped.
          </Flag>
          <ul className={styles.list}>
            {waiting.map((w) => (
              <li key={w.key} className={styles.row} style={{ alignItems: "flex-start" }}>
                <strong style={{ minWidth: 80 }}>
                  <LocalTime iso={timeOf(w)} />
                </strong>
                <span>{describe(w.request)}</span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => void sendNow()} disabled={sending} className={styles.secondary}>
            {sending ? "Sending…" : "Send now"}
          </button>
        </>
      )}
      {[...refused, ...held].some(authorizes) && (
        <Flag kind="error" role="alert">
          <strong>Work isn&apos;t authorized.</strong> OneField couldn&apos;t save an authorization made on this phone. Stop work until it&apos;s saved.
        </Flag>
      )}
      {refused.map((w) => (
        <FlagWithActions
          key={w.key}
          kind="not-saved"
          role="alert"
          actions={
            removing === w.key ? (
              <div className={styles.stack}>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() => {
                    removeWaiting(phoneStore, w.key);
                    setRemoving(null);
                    void sendNow(); // what was held behind it
                  }}
                >
                  Yes, remove it from this phone
                </button>
                <button type="button" className={styles.secondary} onClick={() => setRemoving(null)}>
                  Keep it
                </button>
              </div>
            ) : (
              <div className={styles.stack}>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() => {
                    retryWaiting(phoneStore, w.key);
                    void sendNow();
                  }}
                >
                  Try again
                </button>
                <button type="button" className={styles.secondary} onClick={() => setRemoving(w.key)}>
                  Remove it…
                </button>
              </div>
            )
          }
        >
          <strong>
            <LocalTime iso={timeOf(w)} /> · {describe(w.request)}
          </strong>
          <div>Not saved: {w.refused}</div>
          {w.request.type === "add-note" && <div style={{ whiteSpace: "pre-wrap" }}>What you wrote: {w.request.body}</div>}
          <Details w={w} nameOf={nameOf} />
        </FlagWithActions>
      ))}
      {held.length > 0 && (
        <Flag kind="waiting">
          Waiting until the entry above is saved or removed:
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {held.map((w) => (
              <li key={w.key}>
                <LocalTime iso={timeOf(w)} /> · {describe(w.request)}
                <Details w={w} nameOf={nameOf} />
              </li>
            ))}
          </ul>
        </Flag>
      )}
    </section>
  );
}
