"use client";
// Morning setup's first screen: the work areas already set up today (tap to
// open where you left off), and a new one to start: picked from the job's
// material list or earlier briefings, or typed.

import type { WorkStatus } from "@/lib/checks/work-status";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/field-page";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { type AreaProgress, progressText } from "@/lib/checks/setup-steps";

type Area = { workArea: string; progress: AreaProgress; work: WorkStatus | null };

export function WorkAreaPicker({ choices, areas }: { choices: string[]; areas: Area[] }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const isDone = (area: string) => areas.some((d) => d.workArea.trim().toLowerCase() === area.trim().toLowerCase());
  const open = choices.filter((c) => !isDone(c));
  const start = (area: string) => router.push(`?area=${encodeURIComponent(area.trim())}`);
  const chosen = picked ?? (typed.trim() || null);

  return (
    <>
      {areas.length > 0 && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Today</h2>
          {areas.map((a) => (
            <Link key={a.workArea} href={`?area=${encodeURIComponent(a.workArea)}`} className={f.rowLink}>
              <span className={f.toggleText}>
                <strong>{a.workArea}</strong>
                <span className={f.toggleHint}>{progressText(a.progress, a.work)}</span>
              </span>
              <span aria-hidden="true">›</span>
            </Link>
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
                aria-pressed={picked === area}
                onClick={() => {
                  setPicked(picked === area ? null : area);
                  setTyped("");
                }}
                className={styles.choice}
                style={{ textAlign: "left" }}
              >
                {area}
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
          onChange={(e) => {
            setTyped(e.target.value);
            setPicked(null);
          }}
          placeholder="e.g. 3rd floor"
          maxLength={120}
          className={styles.input}
        />
        {typed.trim() && isDone(typed) && <Flag kind="info">That work area is already set up on this visit. Tap it above to open it.</Flag>}
      </section>

      <BottomBar>
        <button type="button" onClick={() => chosen && start(chosen)} disabled={!chosen || isDone(chosen)} className={styles.primary}>
          {chosen ? `Start: ${chosen}` : "Pick a work area"}
        </button>
      </BottomBar>
    </>
  );
}
