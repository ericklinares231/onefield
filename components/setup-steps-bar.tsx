// Every part of a work area's morning setup, each one tappable, so the tech
// isn't walked one by one (owner, 2026-12-12). Saved parts show ✓; parts that
// need the briefing first say so; "Fix and check again" appears when work is stopped.
import f from "@/components/field.module.css";
import { SetupLink } from "@/components/setup-link";
import styles from "@/components/ui.module.css";
import { type AreaProgress, setupLinks } from "@/lib/checks/setup-steps";
import type { WorkStatus } from "@/lib/checks/work-status";

/** `folded`: on a step's own screen, one "All parts of setup" row that opens the list (fewer choices per screen). */
export function SetupStepsBar(props: { workArea: string; progress: AreaProgress; work: WorkStatus | null; current: string; folded?: boolean; waiting?: AreaProgress }) {
  const base = `?area=${encodeURIComponent(props.workArea)}`;
  const list = (
    <>
      {setupLinks(props.progress, props.work, props.waiting).map((l) => {
        const text = (
          <span className={f.toggleText}>
            <strong>
              {l.state === "done" && !l.notSent ? "✓ " : ""}
              {l.label}
              {l.key === props.current ? " (open now)" : ""}
            </strong>
            <span className={f.toggleHint}>{l.note}</span>
          </span>
        );
        // A saved briefing can't be reopened (it's on the work area's page), so it isn't a link.
        return l.state === "locked" || (l.key === "briefing" && l.state === "done") ? (
          <div key={l.key} className={f.rowLink} aria-disabled="true" style={{ opacity: 0.6 }}>
            {text}
          </div>
        ) : (
          <SetupLink key={l.key} href={l.step ? `${base}&step=${l.step}` : base} className={f.rowLink}>
            {text}
            <span aria-hidden="true">›</span>
          </SetupLink>
        );
      })}
    </>
  );
  return props.folded ? (
    <details className={`${styles.card} ${styles.stack}`}>
      <summary className={f.rowLink}>
        <span className={f.toggleText}>
          <strong>All parts of setup</strong>
          <span className={f.toggleHint}>Briefing, scope, inspection{props.progress.inspection && props.work && !props.work.authorized ? ", Fix and check again" : ""}</span>
        </span>
      </summary>
      <nav aria-label={`Morning setup parts for ${props.workArea}`} className={styles.stack}>
        {list}
      </nav>
    </details>
  ) : (
    <nav aria-label={`Morning setup parts for ${props.workArea}`} className={`${styles.card} ${styles.stack}`}>
      {list}
    </nav>
  );
}
