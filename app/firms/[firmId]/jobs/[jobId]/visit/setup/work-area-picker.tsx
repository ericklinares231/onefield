"use client";
// Pick the work area for a briefing: one from the job's material list or an
// earlier briefing, or type a new one.

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "@/components/ui.module.css";

export function WorkAreaPicker({ choices, done }: { choices: string[]; done: string[] }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const isDone = (area: string) => done.some((d) => d.trim().toLowerCase() === area.trim().toLowerCase());
  const open = choices.filter((c) => !isDone(c));
  const start = (area: string) => router.push(`?area=${encodeURIComponent(area.trim())}`);

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Start a briefing</h2>
      <p className={styles.muted}>Which work area is this briefing for? A visit that covers two areas gets one briefing each.</p>
      {open.length > 0 && (
        <div className={styles.choices}>
          {open.map((area) => (
            <button key={area} type="button" onClick={() => start(area)} className={styles.choice}>
              {area}
            </button>
          ))}
        </div>
      )}
      <div className={styles.inline}>
        <label htmlFor="newArea" className={styles.srOnly}>
          Another work area
        </label>
        <input
          id="newArea"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={open.length > 0 ? "Or type another work area" : "Work area, e.g. 3rd floor"}
          maxLength={120}
          className={styles.input}
          style={{ flex: 1 }}
        />
        <button type="button" onClick={() => typed.trim() && start(typed)} disabled={!typed.trim() || isDone(typed)} className={styles.secondary} style={{ minHeight: 44 }}>
          Start
        </button>
      </div>
      {typed.trim() && isDone(typed) && <p className={styles.flagInfo}>That work area already has a briefing on this visit.</p>}
    </section>
  );
}
