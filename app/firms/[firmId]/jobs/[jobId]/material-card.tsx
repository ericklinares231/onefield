// One material on the job page, as a card that reads top to bottom and fits a
// phone: what it is, where, how much, where it was read from, and its status.
import { ConfirmDelete } from "@/components/confirm-delete";
import { Flag } from "@/components/flag";
import { CATEGORY_LABEL, SOURCE_LABEL, UNIT_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { Material } from "@/lib/db/materials";
import { asbestosTypeText } from "@/lib/checks/asbestos-type";

type Props = {
  firmId: string;
  m: Material;
  isOffice: boolean;
  workAreaAction: (formData: FormData) => Promise<void>;
  confirmAction: (formData: FormData) => Promise<void>;
  deleteAction: (formData: FormData) => Promise<void>;
};

function quantityText(m: Material): string {
  if (m.quantity === null && m.unit === null) return "Quantity not stated";
  if (m.quantity === null) return `Quantity missing (${UNIT_LABEL[m.unit!]})`;
  if (m.unit === null) return `${m.quantity.toLocaleString("en-US")}, unit missing`;
  return `${m.quantity.toLocaleString("en-US")} ${UNIT_LABEL[m.unit]}`;
}

/** A quantity with no unit, or a unit with no quantity: shown as stored, and flagged. */
const halfStated = (m: Material) => (m.quantity === null) !== (m.unit === null);

function sourceText(m: Material): string {
  if (m.extractedBy === "code") return `Read by the app from ${SOURCE_LABEL[m.source].toLowerCase()}`;
  return SOURCE_LABEL[m.source];
}

export function MaterialCard({ firmId, m, isOffice, workAreaAction, confirmAction, deleteAction }: Props) {
  const details = [asbestosTypeText(m.asbestosContent), m.category ? CATEGORY_LABEL[m.category] : null].filter(Boolean).join(" · ");

  return (
    <li className={styles.itemCard}>
      <div className={styles.headerRow}>
        <strong style={{ overflowWrap: "anywhere" }}>{m.material}</strong>
        {m.confirmed ? <span className={styles.badge}>Confirmed</span> : <span className={styles.muted}>Not confirmed</span>}
      </div>
      {details && <span className={styles.muted}>{details}</span>}
      {m.locations && <span>{m.locations}</span>}
      {m.condition && <span className={styles.muted}>Condition: {m.condition}</span>}
      <span>
        {quantityText(m)} · {sourceText(m)}
        {m.documentId && m.sourcePage !== null && (
          <>
            {", "}
            <a href={`/firms/${firmId}/documents/${m.documentId}?page=${m.sourcePage}`} target="_blank" rel="noreferrer">
              page {m.sourcePage} ↗
            </a>
          </>
        )}
        {m.sourceDetail && <span className={styles.muted}> ({m.sourceDetail})</span>}
      </span>

      {halfStated(m) && (
        <Flag kind="review">
          {m.unit === null ? "Unit missing" : "Quantity missing"}: check the page before confirming this row.
        </Flag>
      )}

      {m.workArea === null && isOffice && (
        <form action={workAreaAction} className={styles.stack}>
          <input type="hidden" name="materialId" value={m.id} />
          <label htmlFor={`wa-${m.id}`} className={styles.label}>
            Work area
          </label>
          <div className={styles.inline}>
            <input id={`wa-${m.id}`} name="workArea" required placeholder="e.g. 4th floor" className={styles.input} style={{ minWidth: 0, flex: 1 }} />
            <button type="submit" className={styles.secondary}>
              Save
            </button>
          </div>
        </form>
      )}

      {!m.confirmed &&
        (isOffice ? (
          <div className={styles.controls}>
            {m.workArea === null ? (
              <Flag kind="fix">Add a work area, then confirm this row against its page.</Flag>
            ) : (
              <form action={confirmAction}>
                <input type="hidden" name="materialId" value={m.id} />
                <button type="submit" className={styles.secondary}>
                  Confirm
                </button>
              </form>
            )}
            <ConfirmDelete action={deleteAction} fields={{ materialId: m.id }} what={<strong>{m.material}</strong>} />
          </div>
        ) : (
          <span className={styles.muted}>Awaiting reviewer</span>
        ))}
    </li>
  );
}
