import { CATEGORY_LABEL, SOURCE_LABEL, TECH_SOURCES, UNIT_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { Material } from "@/lib/db/materials";

type Props = {
  firmId: string;
  materials: Material[];
  isOffice: boolean;
  workAreaAction: (formData: FormData) => Promise<void>;
  addAction: (formData: FormData) => Promise<void>;
  confirmAction: (formData: FormData) => Promise<void>;
  deleteAction: (formData: FormData) => Promise<void>;
};

function quantityText(m: Material): string {
  if (m.quantity === null || m.unit === null) return "Not stated";
  return `${m.quantity.toLocaleString("en-US")} ${UNIT_LABEL[m.unit]}`;
}

function sourceText(m: Material): string {
  if (m.extractedBy === "code") return `Read by the app from ${SOURCE_LABEL[m.source].toLowerCase()}`;
  return SOURCE_LABEL[m.source];
}

export function MaterialsSection({
  firmId,
  materials,
  isOffice,
  workAreaAction,
  addAction,
  confirmAction,
  deleteAction,
}: Props) {
  return (
    <section className={styles.card}>
      <h2 className={styles.h2}>Material list</h2>

      {materials.length === 0 ? (
        <p className={styles.muted}>
          {isOffice
            ? "No materials yet. Add them from the inspection report, or leave it for the tech to enter on site."
            : "No scope came with this job. Enter it from the supervisor's briefing below."}
        </p>
      ) : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Work area</th>
                <th>Material</th>
                <th>Category</th>
                <th>Quantity</th>
                <th>Source</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {materials.map((m) => (
                <tr key={m.id}>
                  <td>
                    {m.workArea ??
                      (isOffice ? (
                        <form action={workAreaAction} className={styles.inline}>
                          <input type="hidden" name="materialId" value={m.id} />
                          <label htmlFor={`wa-${m.id}`} className={styles.srOnly}>
                            Work area
                          </label>
                          <input
                            id={`wa-${m.id}`}
                            name="workArea"
                            required
                            placeholder="Work area"
                            className={styles.small}
                            style={{ minWidth: 0, width: 110 }}
                          />
                          <button type="submit" className={styles.secondary}>
                            Save
                          </button>
                        </form>
                      ) : (
                        <span className={styles.muted}>Not set</span>
                      ))}
                  </td>
                  <td>
                    <strong>{m.material}</strong>
                    {m.asbestosContent && <div className={styles.muted}>{m.asbestosContent}</div>}
                    {m.locations && <div className={styles.muted}>{m.locations}</div>}
                    {m.condition && <div className={styles.muted}>Condition: {m.condition}</div>}
                  </td>
                  <td>{m.category ? CATEGORY_LABEL[m.category] : "—"}</td>
                  <td>{quantityText(m)}</td>
                  <td>
                    {sourceText(m)}
                    {m.documentId && m.sourcePage !== null && (
                      <div>
                        <a
                          href={`/firms/${firmId}/documents/${m.documentId}?page=${m.sourcePage}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Page {m.sourcePage} ↗
                        </a>
                      </div>
                    )}
                    {m.sourceDetail && <div className={styles.muted}>{m.sourceDetail}</div>}
                  </td>
                  <td>
                    {m.confirmed ? (
                      <span className={styles.badge}>Confirmed</span>
                    ) : isOffice ? (
                      <div className={styles.controls}>
                        <form action={confirmAction}>
                          <input type="hidden" name="materialId" value={m.id} />
                          <button
                            type="submit"
                            disabled={m.workArea === null}
                            title={m.workArea === null ? "Add a work area first" : undefined}
                            className={styles.secondary}
                          >
                            Confirm
                          </button>
                        </form>
                        <form action={deleteAction}>
                          <input type="hidden" name="materialId" value={m.id} />
                          <button type="submit" className={styles.secondary}>
                            Delete
                          </button>
                        </form>
                      </div>
                    ) : (
                      <span className={styles.muted}>Awaiting reviewer</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form action={addAction} className={styles.stack} style={{ marginTop: 14 }}>
        <h3 className={styles.label}>Add a material</h3>
        <div className={styles.grid2}>
          <div className={styles.field}>
            <label htmlFor="workArea" className={styles.label}>
              Work area
            </label>
            <input id="workArea" name="workArea" required placeholder="e.g. 4th floor" className={styles.input} />
          </div>
          <div className={styles.field}>
            <label htmlFor="material" className={styles.label}>
              Material
            </label>
            <input id="material" name="material" required placeholder="e.g. Floor mastic, black" className={styles.input} />
          </div>
          <div className={styles.field}>
            <label htmlFor="locations" className={styles.label}>
              Locations
            </label>
            <input id="locations" name="locations" placeholder="e.g. Suite 410, under carpet" className={styles.input} />
          </div>
          <div className={styles.field}>
            <label htmlFor="asbestosContent" className={styles.label}>
              Asbestos type and % {isOffice ? "" : "(if known)"}
            </label>
            <input id="asbestosContent" name="asbestosContent" placeholder="e.g. 2–8% chrysotile" className={styles.input} />
          </div>
          <div className={styles.field}>
            <label htmlFor="category" className={styles.label}>
              Category {isOffice ? "" : "(if known)"}
            </label>
            <select id="category" name="category" defaultValue="" className={styles.input}>
              <option value="">Not stated</option>
              {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="quantity" className={styles.label}>
              Quantity
            </label>
            <div className={styles.inline}>
              <input id="quantity" name="quantity" inputMode="decimal" placeholder="820" className={styles.input} style={{ minWidth: 0, flex: 1 }} />
              <label htmlFor="unit" className={styles.srOnly}>
                Unit
              </label>
              <select id="unit" name="unit" defaultValue="" className={styles.input}>
                <option value="">Unit</option>
                {Object.entries(UNIT_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className={styles.field}>
            <label htmlFor="sourceDetail" className={styles.label}>
              {isOffice ? "Report page (optional)" : "Where this came from"}
            </label>
            {isOffice ? (
              <input id="sourceDetail" name="sourceDetail" placeholder="e.g. p. 4" className={styles.input} />
            ) : (
              <select id="sourceDetail" name="sourceDetail" required defaultValue="" className={styles.input}>
                <option value="" disabled>
                  Choose…
                </option>
                {TECH_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <button type="submit" className={styles.primary}>
          Add material
        </button>
      </form>
    </section>
  );
}
