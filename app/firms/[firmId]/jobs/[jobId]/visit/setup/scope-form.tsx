"use client";
// Step 2 of 3, for a job with a material list: tap what is being removed
// today from this work area's rows, then how each is removed (one material
// per screen). Anything not on the list is typed (what and where) and flagged,
// with what the list says at that place. Later days start from the last scope
// for this work area. Kept on the phone until the server confirms the save.

import { BottomBar } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import { ScopeSummary } from "@/components/scope-summary";
import { SetupLink, useSetupDone } from "@/components/setup-link";
import { Toggle } from "@/components/toggle";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import { describeRow, type ListRow, needsScopeChange, scopeStatus, splitByArea, whatTheListSays } from "@/lib/checks/scope";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import type { ScopeRecord } from "@/lib/db/visit-scope";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import { ListRecordsBox } from "./list-records-box";
import { NO_REMOVAL_YET, RemovalPicker, removalProblem } from "./removal-picker";
import { type CarriedScope, carriedPicks, type Pick, rowHint } from "./scope-picks";
import { FixProblem, useProblem } from "@/components/fix-problem";

type Screen = "pick" | "typed" | number;
type Saved = { scopeId: string; picks: Pick[]; screen: Screen; typed: { material: string; location: string }; more: boolean; later: LaterState };

export function ScopeForm(props: {
  firmId: string;
  visitId: string;
  briefingId: string;
  workArea: string;
  rows: ListRow[];
  existing: ScopeRecord | null;
  carried: CarriedScope | null;
  /** Ids of what's still on this phone. */
  notSent: Set<string>;
  skipHref: string;
  areaHref: string;
}) {
  const { firmId, visitId, briefingId, workArea, rows, existing, carried, areaHref } = props;
  const goOn = useSetupDone();
  const save = useFieldSave(firmId);
  const stored = useDraft<Saved>(`${visitId}:${workArea.toLowerCase()}:scope`, () => ({
    scopeId: existing?.id ?? crypto.randomUUID(),
    picks: existing || !carried ? [] : carriedPicks(carried, rows),
    screen: "pick",
    typed: { material: "", location: "" },
    more: false,
    later: NOT_LATER,
  }));
  const { picks, screen, typed, more, later } = stored.value;
  const patch = (p: Partial<Saved>) => stored.setValue((s) => ({ ...s, ...p }));
  const [problem, setProblem] = useProblem();
  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;

  const savedIds = new Set(existing?.items.flatMap((i) => (i.materialId ? [i.materialId] : [])) ?? []);
  const split = splitByArea(rows.filter((r) => !savedIds.has(r.id)), workArea);
  const isPicked = (id: string) => picks.some((p) => p.materialId === id);
  const toggle = (row: ListRow, on: boolean) =>
    patch({
      picks: on
        ? [...picks, { itemId: crypto.randomUUID(), materialId: row.id, typedMaterial: null, typedLocation: null, removal: NO_REMOVAL_YET }]
        : picks.filter((p) => p.materialId !== row.id),
    });
  const nameOf = (p: Pick) => (p.materialId ? (rows.find((r) => r.id === p.materialId)?.material ?? "Material") : (p.typedMaterial ?? ""));
  const statusOf = (p: Pick) =>
    scopeStatus(
      p.materialId ? { materialId: p.materialId, typedMaterial: null, typedLocation: null } : { materialId: null, typedMaterial: p.typedMaterial ?? "", typedLocation: p.typedLocation ?? "" },
      rows,
      workArea,
    );

  function finish(result: "saved" | "waiting", sent: Pick[]) {
    stored.clear();
    const flagged = sent.find((p) => needsScopeChange(statusOf(p)));
    goOn(result, flagged ? `${areaHref}&change=${flagged.itemId}` : areaHref);
  }

  async function send(noRemoval: boolean) {
    setProblem(null);
    if (!noRemoval) {
      for (const p of picks) {
        const missing = removalProblem(p.removal, nameOf(p));
        if (missing) return setProblem(missing);
      }
    }
    const enteredLater = enteredLaterFrom(later, "Enter the time.", "Say why it's entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
    const sent = noRemoval ? [] : picks;
    const ok = await save.run({
      type: "save-scope",
      scopeId: existing?.id ?? stored.value.scopeId,
      briefingId,
      visitId,
      tappedAt: new Date().toISOString(),
      enteredLater,
      noRemoval,
      carriedFrom: existing ? existing.carriedFrom : (carried?.id ?? null),
      newMaterials: [],
      items: sent.map((p) => ({
        id: p.itemId,
        materialId: p.materialId,
        typedMaterial: p.typedMaterial,
        typedLocation: p.typedLocation,
        // Checked above: every sent pick has a method.
        removalMethod: p.removal.method ?? "other",
        removalOther: p.removal.method === "other" ? p.removal.other.trim() : null,
      })),
    });
    if (ok) finish(ok, sent);
  }

  const failure = failed && save.state.status === "failed" && (
    <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok && finish(ok, picks))} onEdit={save.reset} />
  );

  // --- How each is removed: one material per screen --------------------------
  if (typeof screen === "number" && picks[screen]) {
    const p = picks[screen];
    const last = screen === picks.length - 1;
    const row = p.materialId ? rows.find((r) => r.id === p.materialId) : null;
    return (
      <>
        <RemovalPicker
          title={nameOf(p)}
          hint={row ? describeRow(row) : p.typedLocation}
          value={p.removal}
          onChange={(removal) => patch({ picks: picks.map((x, i) => (i === screen ? { ...x, removal } : x)) })}
          disabled={locked}
          position={`Material ${screen + 1} of ${picks.length}`}
        />
        {last && (
          <EnteredLaterFields
            id="scope"
            value={later}
            onChange={(v) => patch({ later: v })}
            disabled={locked}
            checkboxLabel="This was decided earlier"
            timeLabel="Time"
            reasonPlaceholder="e.g. No signal in the basement"
          />
        )}
        <FixProblem problem={problem} />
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
            <button type="button" onClick={() => patch({ screen: screen === 0 ? "pick" : screen - 1 })} className={styles.secondary}>
              Back
            </button>
          )}
        </BottomBar>
      </>
    );
  }

  // --- Something not on the list --------------------------------------------
  if (screen === "typed") {
    const ready = typed.material.trim() && typed.location.trim();
    return (
      <>
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Not on the list</h2>
          <label htmlFor="typedMaterial" className={styles.label}>
            What is being removed
          </label>
          <input id="typedMaterial" value={typed.material} onChange={(e) => patch({ typed: { ...typed, material: e.target.value } })} maxLength={200} placeholder="e.g. Brown adhesive dots" className={styles.input} />
          <label htmlFor="typedLocation" className={styles.label}>
            Where
          </label>
          <input id="typedLocation" value={typed.location} onChange={(e) => patch({ typed: { ...typed, location: e.target.value } })} maxLength={200} placeholder="e.g. Elevator CMU walls" className={styles.input} />
        </section>
        {ready && (
          <ListRecordsBox workArea={workArea} records={whatTheListSays(typed.material, typed.location, rows, workArea)} />
        )}
        <BottomBar>
          <button
            type="button"
            disabled={!ready}
            className={styles.primary}
            onClick={() =>
              patch({
                picks: [...picks, { itemId: crypto.randomUUID(), materialId: null, typedMaterial: typed.material.trim(), typedLocation: typed.location.trim(), removal: NO_REMOVAL_YET }],
                typed: { material: "", location: "" },
                screen: "pick",
              })
            }
          >
            Add to today&apos;s scope (flagged)
          </button>
          <button type="button" onClick={() => patch({ screen: "pick" })} className={styles.secondary}>
            Cancel
          </button>
        </BottomBar>
      </>
    );
  }

  // --- Pick from the list ---------------------------------------------------
  const typedPicks = picks.filter((p) => p.materialId === null);
  const rowToggle = (r: ListRow) => (
    <Toggle key={r.id} checked={isPicked(r.id)} onChange={(on) => toggle(r, on)} disabled={locked} hint={rowHint(r, workArea)}>
      {r.material}
    </Toggle>
  );
  return (
    <>
      {stored.restored && <Flag kind="info">Back where you left off.</Flag>}
      {carried && !existing && (
        <Flag kind="info">
          Started from <LocalTime iso={carried.at} withDate />&apos;s scope for {workArea}. Check each line.
        </Flag>
      )}
      {existing && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Already in today&apos;s scope</h2>
          <ScopeSummary notSent={props.notSent} scope={existing} rows={rows} workArea={workArea} changeHref={(id) => `${areaHref}&change=${id}`} />
        </section>
      )}
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>{existing ? "Add from" : "Tap what's being removed today"} · {workArea} list</h2>
        {split.here.length === 0 ? <p className={styles.muted}>Nothing (else) on the {workArea} list.</p> : split.here.map(rowToggle)}
        {typedPicks.map((p) => (
          <Flag key={p.itemId} kind="review">
            {p.typedMaterial} · {p.typedLocation}: not on the list. Needs a scope change record.{" "}
            <button type="button" onClick={() => patch({ picks: picks.filter((x) => x !== p) })} className={styles.secondary} style={{ marginTop: 8, width: "100%" }}>
              Remove
            </button>
          </Flag>
        ))}
        <button type="button" onClick={() => patch({ screen: "typed" })} disabled={locked} className={styles.secondary}>
          + Something not on the list
        </button>
        {(split.elsewhere.length > 0 || split.noArea.length > 0) && (
          <button type="button" onClick={() => patch({ more: !more })} className={styles.secondary} aria-expanded={more}>
            {more ? "Hide other work areas" : "More: other work areas"}
          </button>
        )}
      </section>
      {more && split.elsewhere.length > 0 && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Other work areas (flagged if picked)</h2>
          {split.elsewhere.map(rowToggle)}
        </section>
      )}
      {more && split.noArea.length > 0 && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>No work area yet (flagged if picked)</h2>
          {split.noArea.map(rowToggle)}
        </section>
      )}
      <FixProblem problem={problem} />
      <div className={styles.stack}>
        {!existing && !failed && (
          <button type="button" onClick={() => void send(true)} disabled={busy} className={styles.secondary}>
            {busy ? "Saving…" : "No removal today (prep / setup only)"}
          </button>
        )}
        <SetupLink href={existing ? areaHref : props.skipHref} className={`${styles.secondary} ${f.buttonLink}`}>
          {existing ? `Back to ${workArea}` : "Skip for now"}
        </SetupLink>
      </div>
      <BottomBar>
        {failure || (
          <button type="button" onClick={() => patch({ screen: 0 })} disabled={picks.length === 0 || busy} className={styles.primary}>
            {picks.length === 0 ? "Tap what's being removed" : `Next: how it's removed (${picks.length})`}
          </button>
        )}
      </BottomBar>
    </>
  );
}
