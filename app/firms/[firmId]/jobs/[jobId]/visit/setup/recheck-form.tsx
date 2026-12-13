"use client";
// "Fix and check again" for one work area after work was stopped (failing or
// no manometer) or not authorized yet: what caused it and what was fixed, then
// (with containment) a new manometer reading, then authorize work if it
// passes, or save that it's still stopped. Kept on the phone until the server
// confirms; every attempt is saved for the reviewer.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import styles from "@/components/ui.module.css";
import { checkPressure, readTypedManometer } from "@/lib/checks/pressure";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { ManometerScreen } from "./manometer-screen";
import { FixProblem } from "@/components/fix-problem";

type Saved = { recheckId: string; cause: string; fix: string; typed: string; positiveOk: boolean; later: LaterState; screen: number };

export function RecheckForm(props: {
  firmId: string;
  visitId: string;
  inspectionId: string;
  workArea: string;
  hasContainment: boolean;
  /** Why work isn't authorized, as saved, to remind the tech. */
  reason: string | null;
  doneHref: string;
}) {
  const router = useRouter();
  const save = useFieldSave(props.firmId);
  const stored = useDraft<Saved>(`${props.visitId}:${props.inspectionId}:recheck`, () => ({
    recheckId: crypto.randomUUID(),
    cause: "",
    fix: "",
    typed: "",
    positiveOk: false,
    later: NOT_LATER,
    screen: 0,
  }));
  // A draft from before "entered later" was added has no later answer.
  const d: Saved = { ...stored.value, later: stored.value.later ?? NOT_LATER };
  const patch = (p: Partial<Saved>) => stored.setValue((s) => ({ ...s, ...p }));
  const [problem, setProblem] = useState<string | null>(null);
  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;

  const screens = props.hasContainment ? 3 : 2;
  const screen = Math.min(d.screen, screens - 1);
  const reading = props.hasContainment ? readTypedManometer(d.typed) : null;
  const pressure = reading && reading.ok ? checkPressure({ reading: reading.reading }) : null;
  const passes = !props.hasContainment || pressure?.status === "pass";

  function screenProblem(n: number): string | null {
    if (n === 0) {
      if (!d.cause.trim()) return "Say what caused it.";
      if (!d.fix.trim()) return "Say what was fixed.";
      return null;
    }
    if (n === 1 && props.hasContainment) {
      if (!reading || !reading.ok) return reading && !reading.ok ? reading.problem : "Enter the new manometer reading.";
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
    const enteredLater = enteredLaterFrom(d.later, "Enter the time of the re-check.", "Say why it's entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
    const ok = await save.run({
      type: "save-recheck",
      recheckId: d.recheckId,
      inspectionId: props.inspectionId,
      visitId: props.visitId,
      tappedAt: new Date().toISOString(),
      enteredLater,
      cause: d.cause,
      fix: d.fix,
      typed: props.hasContainment ? d.typed : null,
      workAuthorized,
    });
    if (ok) done();
  }

  function done() {
    stored.clear();
    router.push(props.doneHref);
    router.refresh();
  }

  const position = <p className={styles.muted}>Part {screen + 1} of {screens}</p>;
  const back = screen > 0 && !locked && (
    <button type="button" onClick={() => patch({ screen: screen - 1 })} className={styles.secondary}>
      Back
    </button>
  );
  const field = (id: "cause" | "fix", label: string, placeholder: string) => (
    <div className={styles.field}>
      <label htmlFor={`${id}-${props.inspectionId}`} className={styles.label}>
        {label}
      </label>
      <input
        id={`${id}-${props.inspectionId}`}
        value={d[id]}
        onChange={(e) => patch({ [id]: e.target.value })}
        disabled={locked}
        placeholder={placeholder}
        className={styles.input}
      />
    </div>
  );

  if (screen === 0) {
    return (
      <>
        {stored.restored && <Flag kind="info">Your unsaved answers are back, as you left them.</Flag>}
        {position}
        {props.reason && <Flag kind="review">{props.reason}</Flag>}
        {field("cause", "What caused it", "e.g. Exhaust hose came off the machine")}
        {field("fix", "What was fixed", "e.g. Hose reattached and taped")}
        {problem && <FixProblem>{problem}</FixProblem>}
        <BottomBar>
          <button type="button" onClick={next} className={styles.primary}>
            Next
          </button>
        </BottomBar>
      </>
    );
  }

  if (screen === 1 && props.hasContainment) {
    return (
      <>
        {position}
        <ManometerScreen
          id={`recheck-${props.inspectionId}`}
          typed={d.typed}
          noManometer={false}
          positiveOk={d.positiveOk}
          onChange={(p) => patch({ typed: p.typed ?? d.typed, positiveOk: p.positiveOk ?? d.positiveOk })}
          disabled={locked}
          allowNone={false}
        />
        {problem && <FixProblem>{problem}</FixProblem>}
        <BottomBar>
          <button type="button" onClick={next} className={styles.primary}>
            Next
          </button>
          {back}
        </BottomBar>
      </>
    );
  }

  return (
    <>
      {position}
      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Re-check · {props.workArea}</h2>
        <span>Cause: {d.cause.trim()}</span>
        <span>Fixed: {d.fix.trim()}</span>
        {props.hasContainment && pressure && (
          <Flag kind={passes ? "ok" : "review"}>
            {passes ? "Pressure passes: work can be authorized." : "Pressure still fails: work stays stopped."}
          </Flag>
        )}
      </section>
      <EnteredLaterFields
        id={`recheck-later-${props.inspectionId}`}
        value={d.later}
        onChange={(v) => patch({ later: v })}
        disabled={locked}
        checkboxLabel="This re-check happened earlier"
        timeLabel="Time of the re-check"
        reasonPlaceholder="e.g. No signal in the basement"
      />
      {problem && <FixProblem>{problem}</FixProblem>}
      <BottomBar>
        {failed && save.state.status === "failed" ? (
          <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok && done())} onEdit={save.reset} />
        ) : (
          <>
            {passes && (
              <button type="button" onClick={() => submit(true)} disabled={busy} className={styles.primary}>
                {busy ? "Saving…" : "Authorize work"}
              </button>
            )}
            <button type="button" onClick={() => submit(false)} disabled={busy} className={passes ? styles.secondary : styles.primary}>
              {busy ? "Saving…" : "Save: work still stopped"}
            </button>
            {back}
          </>
        )}
      </BottomBar>
    </>
  );
}
