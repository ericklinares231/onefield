// The frame every field screen uses: back link, title, "Step x of y", and the
// big field sizes (60 px targets, 17 px text). The main action goes in a
// <BottomBar> (pinned to the bottom, within thumb reach).
import Link from "next/link";
import type { ReactNode } from "react";
import f from "./field.module.css";
import { SetupLink } from "./setup-link";
import styles from "./ui.module.css";

export function FieldPage(props: {
  back: { href: string; label: string };
  eyebrow?: ReactNode;
  title: ReactNode;
  /** "Step 2 of 3 · Today's scope" */
  step?: { n: number; of: number; label: string };
  children: ReactNode;
}) {
  return (
    <main className={`${styles.page} ${f.fieldPage}`}>
      {props.back.href.startsWith("?") ? (
        <SetupLink href={props.back.href} className={styles.back}>
          ← {props.back.label}
        </SetupLink>
      ) : (
        <Link href={props.back.href} className={styles.back}>
          ← {props.back.label}
        </Link>
      )}
      <header className={styles.header}>
        {props.eyebrow && <p className={styles.muted}>{props.eyebrow}</p>}
        <h1 className={styles.title}>{props.title}</h1>
        {props.step && (
          <p className={f.stepLine}>
            Step {props.step.n} of {props.step.of} · {props.step.label}
          </p>
        )}
      </header>
      {props.children}
    </main>
  );
}

/** The main action(s), full width at the bottom of the screen. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className={f.bottomBar}>
      <div className={f.bottomInner}>{children}</div>
    </div>
  );
}
