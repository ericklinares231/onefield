import { CATEGORY_LABEL, UNIT_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { Material } from "@/lib/db/materials";
import { MaterialCard } from "./material-card";
import { AsbestosTypeInput } from "@/components/asbestos-type-input";

type Props = {
  firmId: string;
  materials: Material[];
  isOffice: boolean;
  workAreaAction: (formData: FormData) => Promise<void>;
  addAction: (formData: FormData) => Promise<void>;
  confirmAction: (formData: FormData) => Promise<void>;
  deleteAction: (formData: FormData) => Promise<void>;
};

type Group = { workArea: string | null; rows: Material[] };

/** The same work area however it was typed: "4th Floor", "4th  floor" → "4th floor". */
const areaKey = (workArea: string | null) => (workArea === null ? null : workArea.trim().replace(/\s+/g, " ").toLowerCase());

/**
 * Rows grouped by work area, in list order, headed by the first spelling seen;
 * rows still needing a work area come first.
 */
function byWorkArea(materials: Material[]): Group[] {
  const groups = new Map<string | null, Group>();
  for (const m of materials) {
    const key = areaKey(m.workArea);
    const group = groups.get(key) ?? { workArea: m.workArea, rows: [] };
    group.rows.push(m);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => Number(a.workArea !== null) - Number(b.workArea !== null));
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
    <section id="materials" className={styles.card}>
      <h2 className={styles.h2}>Material list</h2>

      {materials.length === 0 ? (
        <p className={styles.muted}>
          {isOffice
            ? "No materials yet. Add them from the inspection report, or leave it for the tech to enter on site."
            : "No scope came with this job. Enter it on site: Start today's visit → Morning setup → Today's scope."}
        </p>
      ) : (
        byWorkArea(materials).map((g) => {
          const confirmed = g.rows.filter((m) => m.confirmed).length;
          return (
            <div key={g.workArea ?? ""} className={styles.stack} style={{ marginTop: 10 }}>
              <h3 className={styles.label} style={{ margin: 0 }}>
                {g.workArea ?? "Needs a work area"} · {g.rows.length} {g.rows.length === 1 ? "material" : "materials"} · {confirmed} confirmed
              </h3>
              <ul className={styles.list} style={{ gap: 10 }}>
                {g.rows.map((m) => (
                  <MaterialCard
                    key={m.id}
                    firmId={firmId}
                    m={m}
                    isOffice={isOffice}
                    workAreaAction={workAreaAction}
                    confirmAction={confirmAction}
                    deleteAction={deleteAction}
                  />
                ))}
              </ul>
            </div>
          );
        })
      )}

      {isOffice ? (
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
              <input id="locations" name="locations" placeholder="e.g. Suite 210, under carpet" className={styles.input} />
            </div>
            <div className={styles.field}>
              <label htmlFor="asbestosContent" className={styles.label}>
                Asbestos type and %
              </label>
              <AsbestosTypeInput id="asbestosContent" name="asbestosContent" />
            </div>
            <div className={styles.field}>
              <label htmlFor="category" className={styles.label}>
                Category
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
                Report page (optional)
              </label>
              <input id="sourceDetail" name="sourceDetail" placeholder="e.g. p. 4" className={styles.input} />
            </div>
          </div>
          <button type="submit" className={styles.secondary}>
            Add material
          </button>
        </form>
      ) : (
        <p className={styles.muted} style={{ marginTop: 14 }}>
          To add a material from the site, use Start today&apos;s visit → Morning setup → Today&apos;s scope.
        </p>
      )}
    </section>
  );
}
