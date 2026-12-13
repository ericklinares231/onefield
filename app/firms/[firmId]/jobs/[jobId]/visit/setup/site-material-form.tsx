"use client";
// One material row a tech enters on site (a job that came with only an
// address): material, where, quantity and unit if known; asbestos type and
// category behind "More".

import { useState } from "react";
import { BottomBar } from "@/components/field-page";
import f from "@/components/field.module.css";
import { CATEGORY_LABEL, UNIT_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import type { MaterialCategory } from "@/lib/checks/job-setup";
import { readQuantity } from "@/lib/checks/quantity";
import type { MaterialUnit } from "@/lib/db/materials";
import { AsbestosTypeInput } from "@/components/asbestos-type-input";
import { FixProblem } from "@/components/fix-problem";

export type NewRow = { material: string; location: string; quantity: string; unit: MaterialUnit | null; asbestos: string; category: MaterialCategory | null };
export const BLANK: NewRow = { material: "", location: "", quantity: "", unit: null, asbestos: "", category: null };

export function SiteMaterialForm(props: {
  source: string;
  value: NewRow;
  onChange: (v: NewRow) => void;
  onAdd: (row: NewRow) => void;
  onCancel: () => void;
}) {
  const { value: adding } = props;
  const [more, setMore] = useState(Boolean(adding.asbestos || adding.category));
  const [problem, setProblem] = useState<string | null>(null);
  const set = (p: Partial<NewRow>) => props.onChange({ ...adding, ...p });

  function add() {
    setProblem(null);
    if (!adding.material.trim()) return setProblem("Enter the material.");
    if (!adding.location.trim()) return setProblem("Enter where it is.");
    const qty = readQuantity(adding.quantity, adding.unit);
    if (!qty.ok) return setProblem(qty.problem);
    props.onAdd({ ...adding, material: adding.material.trim(), location: adding.location.trim() });
  }

  return (
    <>
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Add a material · from {props.source}</h2>
        <label htmlFor="m" className={styles.label}>Material</label>
        <input id="m" value={adding.material} onChange={(e) => set({ material: e.target.value })} maxLength={200} placeholder="e.g. Black floor mastic, under carpet" className={styles.input} />
        <label htmlFor="l" className={styles.label}>Where</label>
        <input id="l" value={adding.location} onChange={(e) => set({ location: e.target.value })} maxLength={200} placeholder="e.g. Suite 210" className={styles.input} />
        <label htmlFor="q" className={styles.label}>Quantity (if known)</label>
        <input id="q" value={adding.quantity} onChange={(e) => set({ quantity: e.target.value })} inputMode="decimal" placeholder="e.g. 820" className={styles.input} />
        <div className={f.pair} role="group" aria-label="Unit">
          {(Object.keys(UNIT_LABEL) as MaterialUnit[]).map((u) => (
            <button key={u} type="button" aria-pressed={adding.unit === u} onClick={() => set({ unit: adding.unit === u ? null : u })} className={styles.choice}>
              {UNIT_LABEL[u]}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setMore(!more)} className={styles.secondary} aria-expanded={more}>
          {more ? "Hide asbestos type and category" : "More: asbestos type and category (optional)"}
        </button>
        {more && (
          <>
            <label htmlFor="a" className={styles.label}>Asbestos type and %</label>
            <AsbestosTypeInput id="a" value={adding.asbestos} onChange={(v) => set({ asbestos: v })} maxLength={200} />
            <div className={styles.stack} role="group" aria-label="Category">
              {(Object.keys(CATEGORY_LABEL) as MaterialCategory[]).map((c) => (
                <button key={c} type="button" aria-pressed={adding.category === c} onClick={() => set({ category: adding.category === c ? null : c })} className={styles.choice} style={{ textAlign: "left" }}>
                  {CATEGORY_LABEL[c]}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
      {problem && <FixProblem>{problem}</FixProblem>}
      <BottomBar>
        <button type="button" onClick={add} className={styles.primary}>
          Add to today&apos;s scope
        </button>
        <button type="button" onClick={props.onCancel} className={styles.secondary}>
          Cancel
        </button>
      </BottomBar>
    </>
  );
}
