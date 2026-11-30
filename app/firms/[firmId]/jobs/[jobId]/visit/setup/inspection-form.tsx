"use client";
// Step 3 of 3: the pre-work inspection for one work area, a few short screens:
// the crew (licensed? how many workers?), the checklist (up to 5 items a
// screen; only tapped items go in the report),
// the manometer reading or "No manometer on site", then authorize work to
// start (or say why not yet). Kept on the phone until the server confirms.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChoiceButtons } from "@/components/choice-buttons";
import { BottomBar } from "@/components/field-page";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import type { BriefingAnswers } from "@/lib/checks/briefing";
import { checkPressure, readTypedManometer } from "@/lib/checks/pressure";
import { ITEM_LABEL, type ItemResult, itemsFor, type PreWorkItem } from "@/lib/checklists/pre-work";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import { CrewScreen, crewProblem } from "./crew-screen";
import { InspectionReviewCard } from "./inspection-review-card";
import { ManometerScreen } from "./manometer-screen";

type ItemState = { result: ItemResult | null; note: string };
type Saved = {
  inspectionId: string;
  crewLicensed: boolean | null;
  workers: string;
  items: Record<string, ItemState>;
  typed: string;
  noManometer: boolean;
  positiveOk: boolean;
  notYet: boolean;
  notYetReason: string;
  later: LaterState;
  screen: number;
};

const PER_SCREEN = 5;

export function InspectionForm(props: { firmId: string; visitId: string; briefingId: string; workArea: string; briefing: BriefingAnswers }) {
  const { firmId, visitId, briefingId, workArea } = props;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const stored = useDraft<Saved>(`${visitId}:${workArea.toLowerCase()}:inspection`, () => ({
    inspectionId: crypto.randomUUID(),
    crewLicensed: null,
    workers: "",
    items: {},
    typed: "",
    noManometer: false,
    positiveOk: false,
    notYet: false,
    notYetReason: "",
    later: NOT_LATER,
    screen: 0,
  }));
  const d = stored.value;
  const patch = (p: Partial<Saved>) => stored.setValue((s) => ({ ...s, ...p }));
  const [problem, setProblem] = useState<string | null>(null);

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;
  const finish = () => {
    stored.clear();
    router.refresh();
  };

  const items = itemsFor(props.briefing);
  const chunks: PreWorkItem[][] = [];
  for (let i = 0; i < items.length; i += PER_SCREEN) chunks.push(items.slice(i, i + PER_SCREEN));
  // Screens: crew (0), checklist parts (1..n), manometer, authorize.
  const first = 1;
  const screens = chunks.length + 3;
  const screen = Math.min(d.screen, screens - 1);
  const tappedCount = items.filter((i) => d.items[i]?.result).length;
  const reading = d.noManometer ? null : readTypedManometer(d.typed);
  const pressure = reading && reading.ok ? checkPressure({ reading: reading.reading }) : null;
  const setItem = (item: PreWorkItem, p: Partial<ItemState>) =>
    stored.setValue((s) => ({ ...s, items: { ...s.items, [item]: { result: s.items[item]?.result ?? null, note: s.items[item]?.note ?? "", ...p } } }));

  /** What must be fixed on this screen before moving on, or null. */
  function screenProblem(n: number): string | null {
    if (n === 0) return crewProblem(d);
    if (n < first + chunks.length) {
      for (const item of chunks[n - first]) {
        const s = d.items[item];
        if (s?.result === "problem" && !s.note.trim()) return `Say what the problem is with "${ITEM_LABEL[item]}".`;
      }
      return null;
    }
    if (n === first + chunks.length && !d.noManometer) {
      if (!reading || !reading.ok) return reading && !reading.ok ? reading.problem : "Enter the manometer reading, or tap \"No manometer on site\".";
      if (reading.looksPositive && !d.positiveOk) return "The reading is positive. If that's what the manometer shows, tap \"The reading really is positive\".";
    }
    return null;
  }

  function next() {
    setProblem(null);
    const missing = screenProblem(screen);
    if (missing) return setProblem(missing);
    patch({ screen: screen + 1 });
  }

  async function submit(workAuthorized: boolean) {
    setProblem(null);
    for (let n = 0; n < screens - 1; n++) {
      const missing = screenProblem(n);
      if (missing) {
        patch({ screen: n });
        return setProblem(missing);
      }
    }
    if (!workAuthorized && !d.notYetReason.trim()) return setProblem("Say why work isn't authorized to start yet.");
    const enteredLater = enteredLaterFrom(d.later, "Enter the time of the inspection.", "Say why it's entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);

    const ok = await save.run({
      type: "save-inspection",
      inspectionId: d.inspectionId,
      briefingId,
      visitId,
      tappedAt: new Date().toISOString(),
      enteredLater,
      manometer: d.noManometer ? { none: true } : { typed: d.typed },
      crew: { licensed: d.crewLicensed === true, workers: d.workers },
      items: items.flatMap((item) => {
        const s = d.items[item];
        return s?.result ? [{ item, result: s.result, note: s.note.trim() || null }] : [];
      }),
      workAuthorized,
      notAuthorizedReason: workAuthorized ? null : d.notYetReason,
    });
    if (ok) finish();
  }

  const back = screen > 0 && !busy && !failed && (
    <button type="button" onClick={() => patch({ screen: screen - 1 })} className={styles.secondary}>
      Back
    </button>
  );
  const position = <p className={styles.muted}>Part {screen + 1} of {screens}</p>;

  // --- Crew -------------------------------------------------------------------
  if (screen === 0) {
    return (
      <>
        {stored.restored && <Flag kind="info">Your unsaved answers are back, as you left them.</Flag>}
        {position}
        <CrewScreen
          id={`crew-${briefingId}`}
          crewLicensed={d.crewLicensed}
          workers={d.workers}
          onChange={(p) => patch(p)}
          disabled={locked}
        />
        {problem && <Flag kind="fix">{problem}</Flag>}
        <BottomBar>
          <button type="button" onClick={next} className={styles.primary}>
            Next
          </button>
        </BottomBar>
      </>
    );
  }

  // --- Checklist ------------------------------------------------------------
  if (screen < first + chunks.length) {
    return (
      <>
        {position}
        <p style={{ margin: 0 }}>
          Tap what you checked. Only tapped items go in the report ({tappedCount} of {items.length} tapped so far).
        </p>
        {chunks[screen - first].map((item) => {
          const s = d.items[item];
          return (
            <section key={item} className={`${styles.card} ${styles.stack}`}>
              <span>{ITEM_LABEL[item]}</span>
              <ChoiceButtons
                  fill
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
              {s?.result === "problem" && <Flag kind="review">Problem: flagged for the reviewer.</Flag>}
            </section>
          );
        })}
        {problem && <Flag kind="fix">{problem}</Flag>}
        <BottomBar>
          <button type="button" onClick={next} className={styles.primary}>
            Next
          </button>
          {back}
        </BottomBar>
      </>
    );
  }

  // --- Manometer --------------------------------------------------------------
  if (screen === first + chunks.length) {
    return (
      <>
        {position}
        <ManometerScreen
          id={`mano-${briefingId}`}
          typed={d.typed}
          noManometer={d.noManometer}
          positiveOk={d.positiveOk}
          onChange={(p) => patch(p)}
          disabled={locked}
        />
        {problem && <Flag kind="fix">{problem}</Flag>}
        <BottomBar>
          <button type="button" onClick={next} className={styles.primary}>
            Next
          </button>
          {back}
        </BottomBar>
      </>
    );
  }

  // --- Authorize (its own screen: the confirmation for authorizing work) ------
  return (
    <>
      {position}
      <InspectionReviewCard
        workArea={workArea}
        crewLicensed={d.crewLicensed}
        workers={d.workers}
        tapped={tappedCount}
        shown={items.length}
        anyProblem={items.some((i) => d.items[i]?.result === "problem")}
        pressure={pressure}
        noManometer={d.noManometer}
      />
      <EnteredLaterFields
        id={`insp-${briefingId}`}
        value={d.later}
        onChange={(v) => patch({ later: v })}
        disabled={locked}
        checkboxLabel="This inspection happened earlier"
        timeLabel="Time of the inspection"
        reasonPlaceholder="e.g. No signal in the basement"
      />
      {d.notYet && (
        <div className={styles.field}>
          <label htmlFor={`notyet-${briefingId}`} className={styles.label}>
            Why work isn&apos;t authorized yet
          </label>
          <input
            id={`notyet-${briefingId}`}
            value={d.notYetReason}
            onChange={(e) => patch({ notYetReason: e.target.value })}
            disabled={locked}
            placeholder="e.g. Critical barrier open at the HVAC vent"
            className={styles.input}
          />
        </div>
      )}
      {problem && <Flag kind="fix">{problem}</Flag>}
      <BottomBar>
        {failed && save.state.status === "failed" ? (
          <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok && finish())} onEdit={save.reset} />
        ) : d.notYet ? (
          <>
            <button type="button" onClick={() => submit(false)} disabled={busy} className={styles.primary}>
              {busy ? "Saving…" : "Save: work not authorized yet"}
            </button>
            <button type="button" onClick={() => patch({ notYet: false })} disabled={busy} className={styles.secondary}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => submit(true)} disabled={busy} className={styles.primary}>
              {busy ? "Saving…" : "Authorize work to start"}
            </button>
            <button type="button" onClick={() => patch({ notYet: true })} disabled={busy} className={styles.secondary}>
              Not yet…
            </button>
            {back}
          </>
        )}
      </BottomBar>
    </>
  );
}
