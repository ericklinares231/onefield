"use client";
// Step 2 of 3, for a job that came with only an address: the tech enters
// today's scope on site. Where it came from (supervisor briefing, contractor
// work plan, client email, seen on site), then one row per material. The rows
// go into the job's material list marked "entered by tech" with their source
// (the reviewer confirms them before reports are signed) and straight into
// today's scope. Rows entered on earlier days can be tapped again.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { TECH_SOURCES, UNIT_LABEL } from "@/components/labels";
import { ScopeSummary } from "@/components/scope-summary";
import { Toggle } from "@/components/toggle";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import { type ListRow, splitByArea } from "@/lib/checks/scope";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import type { ScopeRecord } from "@/lib/db/visit-scope";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import { NO_REMOVAL_YET, RemovalPicker, removalProblem } from "./removal-picker";
import { BLANK, type NewRow, SiteMaterialForm } from "./site-material-form";
import { type CarriedScope, carriedPicks, type Pick, rowHint } from "./scope-picks";
import { FixProblem } from "@/components/fix-problem";

type Screen = "list" | "source" | "add" | number;
type Saved = {
  scopeId: string;
  source: string | null;
  /** Rows entered on this screen, by the id they'll have on the list. */
  newRows: Record<string, NewRow>;
  picks: Pick[];
  screen: Screen;
  adding: NewRow;
  later: LaterState;
};

export function ScopeEntryForm(props: {
  firmId: string;
  visitId: string;
  briefingId: string;
  workArea: string;
  rows: ListRow[];
  existing: ScopeRecord | null;
  carried: CarriedScope | null;
  skipHref: string;
  areaHref: string;
}) {
  const { firmId, visitId, briefingId, workArea, rows, existing, carried, areaHref } = props;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const stored = useDraft<Saved>(`${visitId}:${workArea.toLowerCase()}:scope-entry`, () => ({
    scopeId: existing?.id ?? crypto.randomUUID(),
    source: null,
    newRows: {},
    picks: existing || !carried ? [] : carriedPicks(carried, rows),
    screen: "list",
    adding: BLANK,
    later: NOT_LATER,
  }));
  const { source, newRows, picks, screen, adding, later } = stored.value;
  const patch = (p: Partial<Saved>) => stored.setValue((s) => ({ ...s, ...p }));
  const [problem, setProblem] = useState<string | null>(null);
  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;

  const savedIds = new Set(existing?.items.flatMap((i) => (i.materialId ? [i.materialId] : [])) ?? []);
  const earlierRows = splitByArea(rows, workArea).here.filter((r) => !savedIds.has(r.id));
  const nameOf = (p: Pick) => (p.materialId && newRows[p.materialId] ? newRows[p.materialId].material : (rows.find((r) => r.id === p.materialId)?.material ?? ""));
  const hintOf = (p: Pick) => {
    const n = p.materialId ? newRows[p.materialId] : undefined;
    if (n) return [n.location, n.quantity && n.unit ? `${n.quantity} ${UNIT_LABEL[n.unit]}` : null].filter(Boolean).join(" · ");
    const r = rows.find((x) => x.id === p.materialId);
    return r ? rowHint(r, workArea) : null;
  };
  const isPicked = (id: string) => picks.some((p) => p.materialId === id);
  const togglePick = (id: string, on: boolean) =>
    patch({ picks: on ? [...picks, { itemId: crypto.randomUUID(), materialId: id, typedMaterial: null, typedLocation: null, removal: NO_REMOVAL_YET }] : picks.filter((p) => p.materialId !== id) });

  function finish() {
    stored.clear();
    router.replace(areaHref);
    router.refresh();
  }

  async function send(noRemoval: boolean) {
    setProblem(null);
    const enteredLater = enteredLaterFrom(later, "Enter the time.", "Say why it's entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
    const sent = noRemoval ? [] : picks;
    const sentNew = Object.entries(newRows).filter(([id]) => sent.some((p) => p.materialId === id));
    const ok = await save.run({
      type: "save-scope",
      scopeId: stored.value.scopeId,
      briefingId,
      visitId,
      tappedAt: new Date().toISOString(),
      enteredLater,
      noRemoval,
      carriedFrom: existing ? existing.carriedFrom : (carried?.id ?? null),
      newMaterials: sentNew.map(([id, n]) => ({
        id,
        material: n.material,
        location: n.location,
        quantity: n.quantity.trim() || null,
        unit: n.unit,
        asbestosContent: n.asbestos.trim() || null,
        category: n.category,
        source: source ?? "",
      })),
      items: sent.map((p) => ({
        id: p.itemId,
        materialId: p.materialId,
        typedMaterial: null,
        typedLocation: null,
        removalMethod: p.removal.method ?? "other",
        removalOther: p.removal.method === "other" ? p.removal.other.trim() : null,
      })),
    });
    if (ok) finish();
  }

  const failure = failed && save.state.status === "failed" && (
    <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok && finish())} onEdit={save.reset} />
  );

  // --- Where today's scope came from (asked once, before the first new row) --
  if (screen === "source") {
    return (
      <>
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Where does today&apos;s scope come from?</h2>
          {TECH_SOURCES.map((s) => (
            <button key={s} type="button" aria-pressed={source === s} onClick={() => patch({ source: s, screen: "add" })} className={styles.choice} style={{ textAlign: "left" }}>
              {s}
            </button>
          ))}
        </section>
        <BottomBar>
          <button type="button" onClick={() => patch({ screen: "list" })} className={styles.secondary}>
            Back
          </button>
        </BottomBar>
      </>
    );
  }

  // --- One material row -----------------------------------------------------
  if (screen === "add") {
    return (
      <SiteMaterialForm
        source={source ?? ""}
        value={adding}
        onChange={(v) => patch({ adding: v })}
        onCancel={() => patch({ screen: "list", adding: BLANK })}
        onAdd={(row) => {
          const id = crypto.randomUUID();
          patch({
            newRows: { ...newRows, [id]: row },
            picks: [...picks, { itemId: crypto.randomUUID(), materialId: id, typedMaterial: null, typedLocation: null, removal: NO_REMOVAL_YET }],
            adding: BLANK,
            screen: "list",
          });
        }}
      />
    );
  }

  // --- How each is removed ----------------------------------------------------
  if (typeof screen === "number" && picks[screen]) {
    const p = picks[screen];
    const last = screen === picks.length - 1;
    return (
      <>
        <RemovalPicker
          title={nameOf(p)}
          hint={hintOf(p)}
          value={p.removal}
          onChange={(removal) => patch({ picks: picks.map((x, i) => (i === screen ? { ...x, removal } : x)) })}
          disabled={locked}
          position={`Material ${screen + 1} of ${picks.length}`}
        />
        {last && (
          <EnteredLaterFields id="scope" value={later} onChange={(v) => patch({ later: v })} disabled={locked} checkboxLabel="This was decided earlier" timeLabel="Time" reasonPlaceholder="e.g. No signal in the basement" />
        )}
        {problem && <FixProblem>{problem}</FixProblem>}
        <BottomBar>
          {failure || (
            <button
              type="button"
              disabled={busy}
              className={styles.primary}
              onClick={() => {
                setProblem(null);
                const missing = removalProblem(p.removal, nameOf(p));
                if (missing) return setProblem(missing);
                if (last) void send(false);
                else patch({ screen: screen + 1 });
              }}
            >
              {busy ? "Saving…" : last ? "Save today's scope" : "Next material"}
            </button>
          )}
          {!busy && !failed && (
            <button type="button" onClick={() => patch({ screen: screen === 0 ? "list" : screen - 1 })} className={styles.secondary}>
              Back
            </button>
          )}
        </BottomBar>
      </>
    );
  }

  // --- The list -------------------------------------------------------------
  const newOnes = picks.filter((p) => p.materialId && newRows[p.materialId]);
  return (
    <>
      {stored.restored && <Flag kind="info">Your unsaved scope is back, as you left it.</Flag>}
      {!existing && earlierRows.length === 0 && (
        <Flag kind="review">
          <strong>No scope came with this job.</strong> Enter it from what you were told. You can start work; the reviewer confirms these rows later.
        </Flag>
      )}
      {existing && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Already in today&apos;s scope</h2>
          <ScopeSummary scope={existing} rows={rows} workArea={workArea} />
        </section>
      )}
      {earlierRows.length > 0 && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Entered for {workArea} before · tap what&apos;s being removed today</h2>
          {earlierRows.map((r) => (
            <Toggle key={r.id} checked={isPicked(r.id)} onChange={(on) => togglePick(r.id, on)} disabled={locked} hint={rowHint(r, workArea)}>
              {r.material}
            </Toggle>
          ))}
        </section>
      )}
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>New today{source ? ` · from ${source}` : ""}</h2>
        {newOnes.length === 0 && <p className={styles.muted}>Nothing added yet.</p>}
        {newOnes.map((p) => (
          <div key={p.itemId} className={styles.row}>
            <span className={styles.who}>
              <strong>{nameOf(p)}</strong>
              <span className={styles.muted}>{hintOf(p)} · entered by tech</span>
            </span>
            <button
              type="button"
              onClick={() => {
                const rest = { ...newRows };
                if (p.materialId) delete rest[p.materialId];
                patch({ newRows: rest, picks: picks.filter((x) => x !== p) });
              }}
              disabled={locked}
              className={styles.secondary}
            >
              Remove
            </button>
          </div>
        ))}
        <button type="button" onClick={() => patch({ screen: source ? "add" : "source" })} disabled={locked} className={styles.secondary}>
          + Add a material
        </button>
      </section>
      {problem && <FixProblem>{problem}</FixProblem>}
      <div className={styles.stack}>
        {!existing && !failed && (
          <button type="button" onClick={() => void send(true)} disabled={busy} className={styles.secondary}>
            {busy ? "Saving…" : "No removal today (prep / setup only)"}
          </button>
        )}
        <Link href={existing ? areaHref : props.skipHref} className={`${styles.secondary} ${f.buttonLink}`}>
          {existing ? `Back to ${workArea}` : "Skip for now"}
        </Link>
      </div>
      <BottomBar>
        {failure || (
          <button type="button" onClick={() => patch({ screen: 0 })} disabled={picks.length === 0 || busy} className={styles.primary}>
            {picks.length === 0 ? "Add what's being removed" : `Next: how it's removed (${picks.length})`}
          </button>
        )}
      </BottomBar>
    </>
  );
}
