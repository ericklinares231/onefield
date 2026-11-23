"use client";
// The pre-work inspection for one work area: tap what you checked (only
// tapped items go in the report), the manometer reading or "No manometer on
// site", then authorize work to start (or say why not yet).

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChoiceButtons } from "@/components/choice-buttons";
import styles from "@/components/ui.module.css";
import type { BriefingAnswers } from "@/lib/checks/briefing";
import { checkPressure, formatReading, readTypedManometer } from "@/lib/checks/pressure";
import { ITEM_LABEL, type ItemResult, itemsFor, type PreWorkItem } from "@/lib/checklists/pre-work";
import { useFieldSave } from "@/lib/db/use-field-save";
import { EnteredLaterFields, enteredLaterFrom, NOT_LATER } from "../entered-later-fields";
import { SaveStatus } from "../save-status";

type ItemState = { result: ItemResult | null; note: string };

export function InspectionForm(props: { firmId: string; visitId: string; briefingId: string; workArea: string; briefing: BriefingAnswers }) {
  const { firmId, visitId, briefingId, workArea } = props;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const [inspectionId] = useState(() => crypto.randomUUID());
  const items = itemsFor(props.briefing);
  const [state, setState] = useState<Record<string, ItemState>>({});
  const [typed, setTyped] = useState("");
  const [noManometer, setNoManometer] = useState(false);
  const [positiveOk, setPositiveOk] = useState(false);
  const [notYet, setNotYet] = useState(false);
  const [notYetReason, setNotYetReason] = useState("");
  const [later, setLater] = useState(NOT_LATER);
  const [problem, setProblem] = useState<string | null>(null);

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;
  const finish = () => router.refresh();

  const tappedCount = items.filter((i) => state[i]?.result).length;
  const reading = noManometer ? null : readTypedManometer(typed);
  const pressure = reading && reading.ok ? checkPressure({ reading: reading.reading }) : null;
  const setItem = (item: PreWorkItem, patch: Partial<ItemState>) =>
    setState((s) => ({ ...s, [item]: { result: s[item]?.result ?? null, note: s[item]?.note ?? "", ...patch } }));

  function flipSign() {
    const t = typed.trim();
    setTyped(t.startsWith("-") ? t.slice(1) : `-${t.replace(/^\+/, "")}`);
  }

  async function submit(workAuthorized: boolean) {
    setProblem(null);
    if (!noManometer) {
      if (!reading || !reading.ok) return setProblem(reading && !reading.ok ? reading.problem : "Enter the manometer reading.");
      if (reading.looksPositive && !positiveOk) {
        return setProblem("The reading is positive. If that's what the manometer shows, tick \"The reading really is positive\".");
      }
    }
    for (const item of items) {
      const s = state[item];
      if (s?.result === "problem" && !s.note.trim()) return setProblem(`Say what the problem is with "${ITEM_LABEL[item]}".`);
    }
    if (!workAuthorized && !notYetReason.trim()) return setProblem("Say why work isn't authorized to start yet.");
    const enteredLater = enteredLaterFrom(later, "Enter the time of the inspection.", "Say why it's entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);

    const ok = await save.run({
      type: "save-inspection",
      inspectionId,
      briefingId,
      visitId,
      tappedAt: new Date().toISOString(),
      enteredLater,
      manometer: noManometer ? { none: true } : { typed },
      items: items.flatMap((item) => {
        const s = state[item];
        return s?.result ? [{ item, result: s.result, note: s.note.trim() || null }] : [];
      }),
      workAuthorized,
      notAuthorizedReason: workAuthorized ? null : notYetReason,
    });
    if (ok) finish();
  }

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Pre-work inspection · {workArea}</h2>
      <p className={styles.muted}>
        Tap what you checked. Only tapped items go in the report ({tappedCount} of {items.length} tapped).
      </p>

      <ul className={styles.list}>
        {items.map((item) => {
          const s = state[item];
          return (
            <li key={item} className={styles.stack} style={{ padding: "10px 0", borderTop: "1px solid var(--line)" }}>
              <span>{ITEM_LABEL[item]}</span>
              <ChoiceButtons
                label={ITEM_LABEL[item]}
                options={[
                  { value: "ok" as ItemResult, text: "OK" },
                  { value: "problem" as ItemResult, text: "Problem", warn: true },
                ]}
                value={s?.result ?? null}
                onChange={(result) => setItem(item, { result: s?.result === result ? null : result })}
                disabled={locked}
              />
              {s?.result && (
                <input
                  aria-label={`Note for ${ITEM_LABEL[item]}`}
                  value={s.note}
                  onChange={(e) => setItem(item, { note: e.target.value })}
                  disabled={locked}
                  placeholder={s.result === "problem" ? "What's the problem? (required)" : "Add a note in your words (optional)"}
                  className={styles.input}
                />
              )}
            </li>
          );
        })}
      </ul>

      <div className={styles.stack} style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
        <label htmlFor={`mano-${briefingId}`} className={styles.label}>
          Manometer (in. w.c.)
        </label>
        {!noManometer && (
          <div className={styles.inline}>
            <button type="button" onClick={flipSign} disabled={locked} className={styles.choice} aria-label="Switch plus or minus">
              ±
            </button>
            <input
              id={`mano-${briefingId}`}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setPositiveOk(false);
              }}
              disabled={locked}
              inputMode="decimal"
              placeholder="-0.022"
              className={styles.input}
              style={{ width: 120, textAlign: "right", fontWeight: 600 }}
            />
            {pressure?.status === "pass" && <span className={styles.badge}>Pass</span>}
            {pressure?.status === "fail" && <span className={styles.flagWarn}>Below -0.020: flagged</span>}
          </div>
        )}
        {!noManometer && reading?.ok && reading.looksPositive && (
          <div className={styles.flagWarn}>
            {formatReading(reading.reading)} is a positive reading. Did you mean negative? Tap ± to switch, or:
            <label className={styles.inline} style={{ marginTop: 6 }}>
              <input type="checkbox" checked={positiveOk} onChange={(e) => setPositiveOk(e.target.checked)} disabled={locked} />
              The reading really is positive
            </label>
          </div>
        )}
        <label className={styles.inline}>
          <input type="checkbox" checked={noManometer} onChange={(e) => setNoManometer(e.target.checked)} disabled={locked} />
          No manometer on site
        </label>
      </div>

      <EnteredLaterFields
        id={`insp-${briefingId}`}
        value={later}
        onChange={setLater}
        disabled={locked}
        checkboxLabel="This inspection happened earlier"
        timeLabel="Time of the inspection"
        reasonPlaceholder="e.g. No signal in the basement"
      />
      {notYet && (
        <div className={styles.field}>
          <label htmlFor={`notyet-${briefingId}`} className={styles.label}>
            Why work isn&apos;t authorized yet
          </label>
          <input
            id={`notyet-${briefingId}`}
            value={notYetReason}
            onChange={(e) => setNotYetReason(e.target.value)}
            disabled={locked}
            placeholder="e.g. Critical barrier open at the HVAC vent"
            className={styles.input}
          />
        </div>
      )}
      {problem && <p className={styles.flagWarn}>{problem}</p>}
      {failed ? (
        <SaveStatus message={save.state.status === "failed" ? save.state.message : null} onRetry={() => void save.retry().then((ok) => ok && finish())} onEdit={save.reset} />
      ) : notYet ? (
        <div className={styles.controls}>
          <button type="button" onClick={() => submit(false)} disabled={busy} className={styles.primary} style={{ padding: "0 16px" }}>
            {busy ? "Saving…" : "Save: work not authorized yet"}
          </button>
          <button type="button" onClick={() => setNotYet(false)} disabled={busy} className={styles.secondary}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          <button type="button" onClick={() => submit(true)} disabled={busy} className={styles.primary} style={{ minHeight: 56 }}>
            {busy ? "Saving…" : "Authorize work to start"}
          </button>
          <button type="button" onClick={() => setNotYet(true)} disabled={busy} className={styles.secondary}>
            Not yet…
          </button>
        </>
      )}
    </section>
  );
}
