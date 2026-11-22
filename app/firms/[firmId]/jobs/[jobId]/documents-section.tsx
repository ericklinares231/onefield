import { DOCUMENT_KIND_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { DocumentSummary } from "@/lib/db/documents";

/** The documents the job was set up from, each opened through a checked link. */
export function DocumentsSection({ firmId, documents }: { firmId: string; documents: DocumentSummary[] }) {
  if (documents.length === 0) return null;
  return (
    <section className={styles.card}>
      <h2 className={styles.h2}>Documents</h2>
      <ul className={styles.list}>
        {documents.map((d) => (
          <li key={d.id} className={styles.row}>
            <div className={styles.who}>
              <span className={styles.name}>{d.fileName}</span>
              <span className={styles.muted}>
                {DOCUMENT_KIND_LABEL[d.kind]} · {d.pageCount} page{d.pageCount === 1 ? "" : "s"}
              </span>
            </div>
            <a href={`/firms/${firmId}/documents/${d.id}`} target="_blank" rel="noreferrer" className={styles.secondary}>
              Open ↗
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
