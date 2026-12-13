"use client";
// Jump to any part of a multi-part form (owner, 2026-12-12: "access other
// parts so it's not one by one"). Numbered buttons; the current part is
// pressed, answered parts show ✓. Nothing is lost by jumping: answers stay on
// the phone, and saving still checks every part (and opens the one to fix).
// "Finish later" leaves with the answers kept.
import Link from "next/link";
import f from "./field.module.css";
import styles from "./ui.module.css";

export function PartPicker(props: {
  parts: { label: string; done: boolean }[];
  current: number;
  onPick: (n: number) => void;
  disabled?: boolean;
  /** Where "Finish later" goes (answers stay on this phone). */
  laterHref: string;
}) {
  const { parts, current } = props;
  return (
    <nav aria-label="Parts of this form" className={styles.stack} style={{ gap: 8 }}>
      <p className={styles.muted} style={{ margin: 0 }}>
        Part {current + 1} of {parts.length}: {parts[current]?.label}. Tap a number to jump.
      </p>
      <div className={f.partRow}>
        {parts.map((p, i) => (
          <button
            key={p.label}
            type="button"
            aria-pressed={i === current}
            aria-label={`Part ${i + 1}: ${p.label}${p.done ? ", answered" : ""}`}
            onClick={() => props.onPick(i)}
            disabled={props.disabled}
            className={`${styles.choice} ${f.partButton}`}
          >
            {i + 1}
            {p.done ? " ✓" : ""}
          </button>
        ))}
      </div>
      <Link href={props.laterHref} className={styles.back} style={{ margin: 0 }}>
        Finish later (your answers are kept on this phone)
      </Link>
    </nav>
  );
}
