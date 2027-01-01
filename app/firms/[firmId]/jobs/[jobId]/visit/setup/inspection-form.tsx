"use client";
// Step 3 of 3: the pre-work inspection for one work area, a few short screens:
// the crew (licensed? how many workers?), the checklist (up to 5 items a
// screen; only tapped items go in the report),
// the manometer reading or "No manometer on site", then authorize work to
// start (or say why not yet). Kept on the phone until the server confirms.

import { BottomBar } from "@/components/field-page";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import type { BriefingAnswers } from "@/lib/checks/briefing";
import { checkPressure, readTypedManometer } from "@/lib/checks/pressure";
import { ITEM_LABEL, itemsFor, type PreWorkItem } from "@/lib/checklists/pre-work";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import { type ItemState, ChecklistItems } from "./checklist-items";
import { CrewScreen, crewProblem } from "./crew-screen";
import { InspectionReviewCard } from "./inspection-review-card";
import { ManometerScreen } from "./manometer-screen";
import { FixProblem, useProblem } from "@/components/fix-problem";
import { PartPicker } from "@/components/part-picker";
import { useSetupDone } from "@/components/setup-link";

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

/**
 * A draft left on the phone before the crew question (2026-11-29) has no crew
 * answers and its screen numbers no longer match: keep its answers and start
 * again at the crew screen.
 */
function upgrade(s: Saved): Saved {
  return typeof (s as Partial<Saved>).workers === "string" ? s : { ...s, crewLicensed: null, workers: "", screen: 0 };
}

export function InspectionForm(props: { firmId: string; visitId: string; briefingId: string; workArea: string; briefing: BriefingAnswers; /** "Finish later" goes here. */ laterHref: string }) {
  const { firmId, visitId, briefingId, workArea } = props;
  const goOn = useSetupDone();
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
  const d = upgrade(stored.value);
  const patch = (p: Partial<Saved>) => stored.setValue((s) => ({ ...upgrade(s), ...p }));
  const [problem, setProblem] = useProblem();

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;
  const finish = (result: "saved" | "waiting") => {
    stored.clear();
    goOn(result);
  };

  const items = itemsFor(props.briefing);
  const chunks: PreWorkItem[][] = [];
  for (let i = 0; i < items.length; i += PER_SCREEN) chunks.push(items.slice(i, i + PER_SCREEN));
  // Screens: crew (0), checklist parts (1..n), manometer (only with containment), authorize.
  const first = 1;
  const hasManometer = props.briefing.containment !== "none";
  const manometerScreen = hasManometer ? first + chunks.length : -1;
  const screens = first + chunks.length + (hasManometer ? 1 : 0) + 1;
  const screen = Math.min(d.screen, screens - 1);
  const tappedCount = items.filter((i) => d.items[i]?.result).length;
  const reading = !hasManometer || d.noManometer ? null : readTypedManometer(d.typed);
  const pressure = reading && reading.ok ? checkPressure({ reading: reading.reading }) : null;
  // A failing reading or no manometer stops work (with containment).
  const stop = !hasManometer ? null : d.noManometer ? "no-manometer" : pressure && pressure.status === "fail" ? "fail" : null;
  const setItem = (item: PreWorkItem, p: Partial<ItemState>) =>
    stored.setValue((s) => ({ ...upgrade(s), items: { ...s.items, [item]: { result: s.items[item]?.result ?? null, note: s.items[item]?.note ?? "", ...p } } }));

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
    if (n === manometerScreen && !d.noManometer) {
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
    const crewLicensed = d.crewLicensed;
    if (typeof crewLicensed !== "boolean") {
      patch({ screen: 0 });
      return setProblem("Answer whether the crew is licensed.");
    }
    if (!workAuthorized && !stop && !d.notYetReason.trim()) return setProblem("Say why work isn't authorized to start yet.");
    const enteredLater = enteredLaterFrom(d.later, "Enter the time of the inspection.", "Say why it's entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);

    const ok = await save.run({
      type: "save-inspection",
      inspectionId: d.inspectionId,
      briefingId,
      visitId,
      tappedAt: new Date().toISOString(),
      enteredLater,
      manometer: !hasManometer || d.noManometer ? { none: true } : { typed: d.typed },
      crew: { licensed: crewLicensed, workers: d.workers },
      items: items.flatMap((item) => {
        const s = d.items[item];
        return s?.result ? [{ item, result: s.result, note: s.note.trim() || null }] : [];
      }),
      workAuthorized,
      notAuthorizedReason: workAuthorized ? null : d.notYetReason,
    });
    if (ok) finish(ok);
  }

  const back = screen > 0 && !busy && !failed && (
    <button type="button" onClick={() => patch({ screen: screen - 1 })} className={styles.secondary}>
      Back
    </button>
  );
  // Jump to any part; saving still checks every part and opens the one to fix.
  const parts = [
    { label: "Crew", done: crewProblem(d) === null },
    ...chunks.map((chunk, i) => ({ label: `Checklist ${i + 1} of ${chunks.length}`, done: chunk.some((item) => d.items[item]?.result) && screenProblem(first + i) === null })),
    ...(hasManometer ? [{ label: "Manometer", done: (d.noManometer || reading?.ok === true) && screenProblem(manometerScreen) === null }] : []),
    { label: "Authorize work", done: false },
  ];
  const position = (
    <PartPicker
      parts={parts}
      current={screen}
      onPick={(n) => (setProblem(null), patch({ screen: n }))}
      disabled={busy || failed}
      laterHref={props.laterHref}
    />
  );

  // --- Crew -------------------------------------------------------------------
  if (screen === 0) {
    return (
      <>
        {stored.restored && <Flag kind="info">Back where you left off.</Flag>}
        {position}
        <CrewScreen
          id={`crew-${briefingId}`}
          crewLicensed={d.crewLicensed}
          workers={d.workers}
          onChange={(p) => patch(p)}
          disabled={locked}
        />
        <FixProblem problem={problem} />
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
          Tap what you checked. You can leave items you didn&apos;t check: only tapped items go in the report ({tappedCount} of {items.length} tapped so far).
        </p>
        <ChecklistItems items={chunks[screen - first]} state={d.items} onChange={setItem} disabled={locked} />
        <FixProblem problem={problem} />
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
  if (screen === manometerScreen) {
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
        <FixProblem problem={problem} />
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
        noManometer={hasManometer && d.noManometer}
        noContainment={!hasManometer}
        stop={stop}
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
      {(d.notYet || stop) && (
        <div className={styles.field}>
          <label htmlFor={`notyet-${briefingId}`} className={styles.label}>
            {stop ? "Anything to add? (optional)" : "Why work isn't authorized yet"}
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
      <FixProblem problem={problem} />
      <BottomBar>
        {failed && save.state.status === "failed" ? (
          <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok && finish(ok))} onEdit={save.reset} />
        ) : stop || d.notYet ? (
          <>
            <button type="button" onClick={() => submit(false)} disabled={busy} className={styles.primary}>
              {busy ? "Saving…" : stop ? "Save: work stopped" : "Save: work not authorized yet"}
            </button>
            {stop ? back : (
              <button type="button" onClick={() => patch({ notYet: false })} disabled={busy} className={styles.secondary}>
                Cancel
              </button>
            )}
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
