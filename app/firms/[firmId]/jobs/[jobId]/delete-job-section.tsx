import styles from "@/components/ui.module.css";

type Props = {
  materialCount: number;
  documentCount: number;
  techCount: number;
  visitCount: number;
  action: (formData: FormData) => Promise<void>;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Admins only: permanently delete a job that never happened. */
export function DeleteJobSection({ materialCount, documentCount, techCount, visitCount, action }: Props) {
  if (visitCount > 0) {
    return (
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Delete job</h2>
        <p className={styles.muted}>
          This job has {plural(visitCount, "visit")} recorded, and field work is never deleted, so the job can&apos;t be
          deleted. (A &ldquo;Cancelled&rdquo; status is coming for jobs like this.)
        </p>
      </section>
    );
  }
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Delete job</h2>
      <p className={styles.muted}>
        For a job entered by mistake or cancelled before any field work. This can&apos;t be undone: it also deletes{" "}
        {plural(materialCount, "material row")}, {plural(documentCount, "uploaded document")} and{" "}
        {plural(techCount, "tech assignment")}.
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
