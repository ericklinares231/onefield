"use client";
// The visit screen's quick actions, always on screen at the bottom (owner,
// 2026-12-12: "access other parts so it's not one by one"): Note, Photo,
// Sample, Check out. Note jumps to the note box and puts the cursor in it;
// Check out opens the check-out step where it is on the page.
import Link from "next/link";
import f from "./field.module.css";
import styles from "./ui.module.css";

export const OPEN_CHECKOUT_EVENT = "onefield:open-checkout";

export function VisitQuickActions(props: { photoHref: string; sampleHref: string }) {
  const note = () => {
    const box = document.getElementById("note") as HTMLTextAreaElement | null;
    box?.scrollIntoView({ block: "center", behavior: "smooth" });
    // While a note is saving or waiting for "tap to retry", the box is locked: the message there says why.
    if (box && !box.disabled) box.focus({ preventScroll: true });
  };
  return (
    <div className={f.quickRow} role="group" aria-label="Quick actions">
      <button type="button" onClick={note} className={styles.secondary}>
        Note
      </button>
      <Link href={props.photoHref} className={`${styles.secondary} ${f.buttonLink}`}>
        Photo
      </Link>
      <Link href={props.sampleHref} className={`${styles.secondary} ${f.buttonLink}`}>
        Sample
      </Link>
      <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_CHECKOUT_EVENT))} className={styles.secondary}>
        Check out
      </button>
    </div>
  );
}
