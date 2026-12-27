import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";

type Props = {
  materialCount: number;
  documentCount: number;
  techCount: number;
  visitCount: number;
  action: (formData: FormData) => Promise<void>;
  /** Cancelled: why, by whom and when; null if not cancelled. */
  cancelled: { reason: string; by: string; at: string } | null;
  /** A complete job keeps its records and isn't cancelled. */
  complete: boolean;
  cancelAction: (formData: FormData) => Promise<void>;
  restoreAction: (formData: FormData) => Promise<void>;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Admins only: permanently delete a job that never happened. A job with visits can't
 * be deleted (field work is never deleted): it can be cancelled with a reason instead,
 * and restored.
 */
export function DeleteJobSection({ materialCount, documentCount, techCount, visitCount, action, cancelled, complete, cancelAction, restoreAction }: Props) {
  if (cancelled) {
    return (
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Cancelled job</h2>
        <Flag kind="info">
          Cancelled by {cancelled.by}, <LocalTime iso={cancelled.at} withDate />: {cancelled.reason}
        </Flag>
        <p className={styles.muted} style={{ margin: 0 }}>
          Its {plural(visitCount, "visit")} and records stay. It takes no new visits and doesn&apos;t show on the techs&apos; home screens.
        </p>
        <form action={restoreAction}>
          <button type="submit" className={styles.secondary}>
            Restore job (back to Active)
          </button>
        </form>
      </section>
    );
  }
  if (visitCount > 0 && complete) {
    return (
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Delete job</h2>
        <p className={styles.muted} style={{ margin: 0 }}>
          This job is complete and has {plural(visitCount, "visit")} recorded. Field work is never deleted, and a complete job isn&apos;t cancelled.
        </p>
      </section>
    );
  }
  if (visitCount > 0) {
    return (
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Cancel job</h2>
        <p className={styles.muted} style={{ margin: 0 }}>
          This job has {plural(visitCount, "visit")} recorded, and field work is never deleted, so it can&apos;t be deleted.
          Cancel it instead: its records stay, it takes no new visits, and it leaves the techs&apos; home screens. You can restore it later.
        </p>
        <form action={cancelAction} className={styles.stack}>
          <label htmlFor="cancelReason" className={styles.label}>
            Why is it cancelled?
          </label>
          <input id="cancelReason" name="reason" required maxLength={300} placeholder="e.g. Client called off the project" className={styles.input} />
          <button type="submit" className={styles.secondary} style={{ color: "var(--danger)" }}>
            Cancel job
          </button>
        </form>
      </section>
    );
  }
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Delete job</h2>
      <p className={styles.muted}>
        For a job entered by mistake or cancelled before any field work. This can&apos;t be undone: it also deletes{" "}
        {plural(materialCount, "material row")}, {plural(documentCount, "uploaded document")} and{" "}
        {plural(techCount, "assignment")}.
      </p>
      <form action={action} className={styles.inline}>
        <label htmlFor="confirmDelete" className={styles.srOnly}>
          Type delete to confirm
        </label>
        <input
          id="confirmDelete"
          name="confirm"
          required
          autoComplete="off"
          placeholder="Type delete"
          className={styles.input}
          style={{ minWidth: 0, flex: 1 }}
        />
        <button type="submit" className={styles.secondary} style={{ color: "var(--danger)" }}>
          Delete job
        </button>
      </form>
    </section>
  );
}
