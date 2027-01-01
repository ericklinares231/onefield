"use client";
// Morning setup's first screen: the work areas already set up today (tap to
// open where you left off), and a new one to start: one tap on a work area from
// the job's material list or earlier briefings, or type one and tap Start.

import type { WorkStatus } from "@/lib/checks/work-status";
import { useEffect, useState } from "react";
import { BottomBar } from "@/components/field-page";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import { openSetup, SetupLink } from "@/components/setup-link";
import styles from "@/components/ui.module.css";
import { type AreaProgress, progressText } from "@/lib/checks/setup-steps";

/** `notSent`: part of it is still on this phone. */
type Area = { workArea: string; progress: AreaProgress; work: WorkStatus | null; notSent: boolean };

/** Briefings started on this phone and not saved yet (Finish later), by their draft key. */
function unfinishedBriefings(visitId: string): string[] {
  try {
    const prefix = `onefield.draft.${visitId}:`;
    return Object.keys(window.localStorage)
      .filter((k) => k.startsWith(prefix) && k.endsWith(":briefing"))
      .map((k) => k.slice(prefix.length, -":briefing".length));
  } catch {
    return [];
  }
}

export function WorkAreaPicker({ choices, areas, visitId }: { choices: string[]; areas: Area[]; visitId: string }) {
  const [typed, setTyped] = useState("");
  const [unfinished, setUnfinished] = useState<string[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this phone's storage after load
    setUnfinished(unfinishedBriefings(visitId));
  }, [visitId]);
  const isDone = (area: string) => areas.some((d) => d.workArea.trim().toLowerCase() === area.trim().toLowerCase());
  const open = choices.filter((c) => !isDone(c) && !unfinished.includes(c.trim().toLowerCase()));
  const start = (area: string) => openSetup(`?area=${encodeURIComponent(area.trim())}`);
  const chosen = typed.trim() || null;

  // The draft key is lower case: show the name as listed when it's one of the choices.
  const named = (key: string) => choices.find((c) => c.trim().toLowerCase() === key) ?? key;
  const half = unfinished.filter((k) => !isDone(k));

  return (
    <>
      {half.length > 0 && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Unfinished briefings</h2>
          <p className={styles.muted} style={{ margin: 0 }}>Your answers are kept on this phone.</p>
          {half.map((k) => (
            <button key={k} type="button" onClick={() => start(named(k))} className={f.rowLink} style={{ textAlign: "left", width: "100%" }}>
              <span className={f.toggleText}>
                <strong>{named(k)}</strong>
                <span className={f.toggleHint}>Continue the briefing</span>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          ))}
        </section>
      )}
      {areas.length > 0 && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Today</h2>
          {areas.map((a) => (
            <SetupLink key={a.workArea} href={`?area=${encodeURIComponent(a.workArea)}`} className={f.rowLink}>
              <span className={f.toggleText}>
                <strong>{a.workArea}</strong>
                <span className={f.toggleHint}>
                  {progressText(a.progress, a.work)}
                  {a.notSent ? " · on this phone, not sent yet" : ""}
                </span>
              </span>
              <span aria-hidden="true">›</span>
            </SetupLink>
          ))}
        </section>
      )}

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>{areas.length > 0 ? "Another work area" : "Which work area?"}</h2>
        <p className={styles.muted}>A visit that covers two areas sets up each one.</p>
        {open.length > 0 && (
          <div className={styles.stack} role="group" aria-label="Work areas">
            {open.map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => start(area)}
                className={f.rowLink}
                style={{ textAlign: "left", width: "100%" }}
              >
                <span className={f.toggleText}>
                  <strong>{area}</strong>
                  <span className={f.toggleHint}>Tap to start</span>
                </span>
                <span aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        )}
        <label htmlFor="newArea" className={styles.label}>
          {open.length > 0 ? "Or type another work area" : "Work area"}
        </label>
        <input
          id="newArea"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="e.g. 3rd floor"
          maxLength={120}
          className={styles.input}
        />
        {typed.trim() && isDone(typed) && <Flag kind="info">That work area is already set up on this visit. Tap it above to open it.</Flag>}
      </section>

      {chosen && (
        <BottomBar>
          <button type="button" onClick={() => start(chosen)} disabled={isDone(chosen)} className={styles.primary}>
            Start: {chosen}
          </button>
        </BottomBar>
      )}
    </>
  );
}
