// Every part of a work area's morning setup, each one tappable, so the tech
// isn't walked one by one (owner, 2026-12-12). Saved parts show ✓; parts that
// need the briefing first say so; "Fix and check again" appears when work is stopped.
import Link from "next/link";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import { type AreaProgress, setupLinks } from "@/lib/checks/setup-steps";
import type { WorkStatus } from "@/lib/checks/work-status";

export function SetupStepsBar(props: { workArea: string; progress: AreaProgress; work: WorkStatus | null; current: string }) {
  const base = `?area=${encodeURIComponent(props.workArea)}`;
  return (
    <nav aria-label={`Morning setup parts for ${props.workArea}`} className={`${styles.card} ${styles.stack}`}>
      {setupLinks(props.progress, props.work).map((l) => {
        const text = (
          <span className={f.toggleText}>
            <strong>
              {l.state === "done" ? "✓ " : ""}
              {l.label}
              {l.key === props.current ? " (open now)" : ""}
            </strong>
            <span className={f.toggleHint}>{l.note}</span>
          </span>
        );
        return l.state === "locked" ? (
          <div key={l.key} className={f.rowLink} aria-disabled="true" style={{ opacity: 0.6 }}>
            {text}
          </div>
        ) : (
          <Link key={l.key} href={l.step ? `${base}&step=${l.step}` : base} className={f.rowLink}>
            {text}
            <span aria-hidden="true">›</span>
          </Link>
        );
      })}
    </nav>
  );
}
