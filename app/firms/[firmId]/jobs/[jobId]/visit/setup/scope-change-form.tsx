"use client";
// A material being removed that isn't on this work area's list needs a scope
// change record: what, where, who approved it, tested or assumed. Saving it
// also adds the material to the work area's list as "entered by tech" for the
// reviewer to confirm. Two short screens; kept on the phone until saved.


import { ChoiceButtons } from "@/components/choice-buttons";
import { BottomBar } from "@/components/field-page";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import { UNIT_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import { readQuantity } from "@/lib/checks/quantity";
import { describeRow, type ListRow, scopeStatus, whatTheListSays } from "@/lib/checks/scope";
import type { MaterialUnit } from "@/lib/db/materials";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import type { ScopeChangeRecord, ScopeItemRecord } from "@/lib/db/visit-scope";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import { SetupLink, useSetupDone } from "@/components/setup-link";
import { ListRecordsBox } from "./list-records-box";
import { FixProblem, useProblem } from "@/components/fix-problem";

type Saved = {
  changeId: string;
  materialRowId: string;
  part: 1 | 2;
  material: string;
  location: string;
  quantity: string;
  unit: MaterialUnit | null;
  approvedBy: string;
  basis: "tested" | "assumed" | null;
  basisNote: string;
  later: LaterState;
};

export function ScopeChangeForm(props: {
  firmId: string;
  visitId: string;
  workArea: string;
  item: ScopeItemRecord;
  change: ScopeChangeRecord | null;
  /** That change is still on this phone. */
  notSent: boolean;
  rows: ListRow[];
  approvers: string[];
  /** Where to go once it's recorded (or "record later"). */
  next: string;
}) {
  const { firmId, visitId, workArea, item, change, rows } = props;
  const goOn = useSetupDone();
  const save = useFieldSave(firmId);
  const row = item.materialId ? rows.find((r) => r.id === item.materialId) : undefined;
  const stored = useDraft<Saved>(`${visitId}:change:${item.id}`, () => ({
    changeId: crypto.randomUUID(),
    materialRowId: crypto.randomUUID(),
    part: 1,
    material: item.typedMaterial ?? row?.material ?? "",
    location: item.typedLocation ?? "",
    quantity: "",
    unit: null,
    approvedBy: "",
    basis: null,
    basisNote: "",
    later: NOT_LATER,
  }));
  const d = stored.value;
  const patch = (p: Partial<Saved>) => stored.setValue((s) => ({ ...s, ...p }));
  const [problem, setProblem] = useProblem();
  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;
  const recordLater = (
    <SetupLink href={props.next} className={`${styles.secondary} ${f.buttonLink}`}>
      Record it later (stays flagged)
    </SetupLink>
  );

  if (change) {
    return (
      <>
        <Flag kind={props.notSent ? "waiting" : "ok"}>
          Scope change {props.notSent ? "on this phone, not sent yet" : "recorded"} for {change.material} ({change.location}): approved by {change.approvedBy}, {change.basis}.
        </Flag>
        <BottomBar>
          <SetupLink href={props.next} className={styles.linkButton}>
            Continue
          </SetupLink>
        </BottomBar>
      </>
    );
  }

  const status = scopeStatus(
    item.materialId ? { materialId: item.materialId, typedMaterial: null, typedLocation: null } : { materialId: null, typedMaterial: item.typedMaterial ?? "", typedLocation: item.typedLocation ?? "" },
    rows,
    workArea,
  );

  function finish(result: "saved" | "waiting") {
    stored.clear();
    goOn(result, props.next);
  }

  function toPart2() {
    setProblem(null);
    if (!d.material.trim()) return setProblem("Enter what is being removed.");
    if (!d.location.trim()) return setProblem("Enter where it is.");
    const qty = readQuantity(d.quantity, d.unit);
    if (!qty.ok) return setProblem(qty.problem);
    patch({ part: 2 });
  }

  async function submit() {
    setProblem(null);
    if (!d.approvedBy.trim()) return setProblem("Enter who approved removing it.");
    if (!d.basis) return setProblem("Tap Tested or Assumed.");
    const enteredLater = enteredLaterFrom(d.later, "Enter the time.", "Say why it's entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
    const ok = await save.run({
      type: "save-scope-change",
      changeId: d.changeId,
      materialRowId: d.materialRowId,
      scopeItemId: item.id,
      visitId,
      tappedAt: new Date().toISOString(),
      enteredLater,
      material: d.material,
      location: d.location,
      approvedBy: d.approvedBy,
      basis: d.basis,
      basisNote: d.basisNote.trim() || null,
      quantity: d.quantity.trim() || null,
      unit: d.unit,
    });
    if (ok) finish(ok);
  }

  if (d.part === 1) {
    return (
      <>
        <p className={styles.muted}>Part 1 of 2 · what and where</p>
        {status.kind === "other-area" && (
          <Flag kind="review">
            {describeRow(status.row)} is listed for {status.listedIn}, not {workArea}.
          </Flag>
        )}
        {status.kind === "not-on-list" && (
          <ListRecordsBox workArea={workArea} records={whatTheListSays(item.typedMaterial ?? "", item.typedLocation ?? "", rows, workArea)} />
        )}
        <section className={`${styles.card} ${styles.stack}`}>
          <label htmlFor="what" className={styles.label}>Being removed</label>
          <input id="what" value={d.material} onChange={(e) => patch({ material: e.target.value })} maxLength={200} className={styles.input} />
          <label htmlFor="where" className={styles.label}>Where ({workArea})</label>
          <input id="where" value={d.location} onChange={(e) => patch({ location: e.target.value })} maxLength={200} placeholder="e.g. Elevator CMU walls" className={styles.input} />
          <label htmlFor="qty" className={styles.label}>Quantity (if known)</label>
          <input id="qty" value={d.quantity} onChange={(e) => patch({ quantity: e.target.value })} inputMode="decimal" className={styles.input} />
          <div className={f.pair} role="group" aria-label="Unit">
            {(Object.keys(UNIT_LABEL) as MaterialUnit[]).map((u) => (
              <button key={u} type="button" aria-pressed={d.unit === u} onClick={() => patch({ unit: d.unit === u ? null : u })} className={styles.choice}>
                {UNIT_LABEL[u]}
              </button>
            ))}
          </div>
        </section>
        <FixProblem problem={problem} />
        <BottomBar>
          <button type="button" onClick={toPart2} className={styles.primary}>
            Next: who approved it
          </button>
          {recordLater}
        </BottomBar>
      </>
    );
  }

  return (
    <>
      {stored.restored && <Flag kind="info">Back where you left off.</Flag>}
      <p className={styles.muted}>Part 2 of 2 · approval</p>
      <section className={`${styles.card} ${styles.stack}`}>
        <span>
          <strong>{d.material}</strong> · {d.location}
        </span>
        <span className={styles.label}>Approved by</span>
        {props.approvers.length > 0 && (
          <ChoiceButtons
            label="Approved on this job before"
            options={props.approvers.map((a) => ({ value: a, text: a }))}
            value={d.approvedBy.trim() || null}
            onChange={(approvedBy) => patch({ approvedBy })}
            disabled={locked}
          />
        )}
        <input aria-label="Approved by" value={d.approvedBy} onChange={(e) => patch({ approvedBy: e.target.value })} disabled={locked} maxLength={200} placeholder="Name and company" className={styles.input} />
        <span className={styles.label}>Tested or assumed?</span>
        <div className={f.pair} role="group" aria-label="Tested or assumed">
          {(["tested", "assumed"] as const).map((b) => (
            <button key={b} type="button" aria-pressed={d.basis === b} onClick={() => patch({ basis: b })} disabled={locked} className={styles.choice}>
              {b === "tested" ? "Tested" : "Assumed"}
            </button>
          ))}
        </div>
        {d.basis && (
          <input
            aria-label="Note"
            value={d.basisNote}
            onChange={(e) => patch({ basisNote: e.target.value })}
            disabled={locked}
            maxLength={500}
            placeholder={d.basis === "tested" ? "Sample ID or lab report (optional)" : "Note (optional)"}
            className={styles.input}
          />
        )}
      </section>
      <EnteredLaterFields id="change" value={d.later} onChange={(v) => patch({ later: v })} disabled={locked} checkboxLabel="This was approved earlier" timeLabel="Time" reasonPlaceholder="e.g. Approved by phone before check-in" />
      <Flag kind="info">Saving adds it to the {workArea} list as entered by tech. The reviewer sees the change in the report.</Flag>
      <FixProblem problem={problem} />
      <BottomBar>
        {failed && save.state.status === "failed" ? (
          <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok && finish(ok))} onEdit={save.reset} />
        ) : (
          <button type="button" onClick={submit} disabled={busy} className={styles.primary}>
            {busy ? "Saving…" : "Save scope change"}
          </button>
        )}
        {!busy && !failed && (
          <button type="button" onClick={() => patch({ part: 1 })} className={styles.secondary}>
            Back
          </button>
        )}
      </BottomBar>
    </>
  );
}
