"use client";
// The supervisor briefing for one work area. Day 1: every question answered.
// Later days: starts from the previous briefing; each line is tapped Same or
// Change, and nothing saves until every line is tapped.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import {
  BRIEFING_GROUPS,
  type BriefingAnswers,
  type BriefingGroup,
  briefingFlags,
  checkBriefingAnswers,
  checkConfirmations,
  type Confirmation,
  describeGroup,
  GROUP_LABEL,
} from "@/lib/checks/briefing";
import { useFieldSave } from "@/lib/db/use-field-save";
import { EnteredLaterFields, enteredLaterFrom, NOT_LATER } from "../entered-later-fields";
import { SaveStatus } from "../save-status";
import { blankDraft, type Draft, draftFrom, draftToAnswers, GroupEditor } from "./briefing-editors";

export type PreviousBriefing = { id: string; at: string; answers: BriefingAnswers };

export function BriefingForm(props: { firmId: string; visitId: string; workArea: string; previous: PreviousBriefing | null }) {
  const { firmId, visitId, workArea, previous } = props;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const [briefingId] = useState(() => crypto.randomUUID());
  const [draft, setDraft] = useState<Draft>(() => (previous ? draftFrom(previous.answers) : blankDraft()));
  const [taps, setTaps] = useState<Partial<Record<BriefingGroup, Confirmation>>>({});
  const [later, setLater] = useState(NOT_LATER);
  const [problem, setProblem] = useState<string | null>(null);

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;
  const finish = () => {
    router.replace(window.location.pathname);
    router.refresh();
  };

  const asAnswers = draftToAnswers(draft);
  const flags = asAnswers ? briefingFlags(asAnswers) : [];

  function tapSame(group: BriefingGroup) {
    if (!previous) return;
    // "Same" puts that line back to yesterday's answer.
    setDraft((d) => ({ ...d, ...pick(draftFrom(previous.answers), group) }));
    setTaps((t) => ({ ...t, [group]: "same" }));
  }

  async function submit() {
    setProblem(null);
    const answers = draftToAnswers(draft);
    if (!answers) return setProblem("Answer every question before saving.");
    const checked = checkBriefingAnswers(answers);
    if (!checked.ok) return setProblem(checked.problem);
    // With no containment the machines line isn't shown; it follows from the containment answer.
    const allTaps = { ...taps };
    if (previous && checked.answers.containment === "none") {
      allTaps.negativeAir = describeGroup(previous.answers, "negativeAir") === describeGroup(checked.answers, "negativeAir") ? "same" : "changed";
    }
    if (previous) {
      const confirmed = checkConfirmations(previous.answers, checked.answers, allTaps);
      if (!confirmed.ok) return setProblem(confirmed.problem);
    }
    const enteredLater = enteredLaterFrom(later, "Enter the time of the briefing.", "Say why it's entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
    const ok = await save.run({
      type: "save-briefing",
      briefingId,
      visitId,
      workArea,
      tappedAt: new Date().toISOString(),
      enteredLater,
      answers: checked.answers,
      carriedFrom: previous?.id ?? null,
      confirmations: previous ? allTaps : null,
    });
    if (ok) finish();
  }

  const groups = BRIEFING_GROUPS.filter((g) => g !== "negativeAir" || draft.containment !== "none");

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Supervisor briefing · {workArea}</h2>
      {previous ? (
        <p className={styles.ok}>
          Carried over from <LocalTime iso={previous.at} withDate />. Confirm each line or change it; changes go in the log.
        </p>
      ) : (
        <p className={styles.muted}>First briefing for this work area: answer every question.</p>
      )}

      {groups.map((group) => {
        const tap = taps[group];
        const editing = !previous || tap === "changed";
        return (
          <div key={group} className={styles.stack} style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <span className={styles.label}>{GROUP_LABEL[group]}</span>
            {previous && (
              <div className={styles.row} style={{ borderTop: "none", padding: 0 }}>
                <span>{tap === "changed" && asAnswers ? describeGroup(asAnswers, group) : describeGroup(previous.answers, group)}</span>
                <div className={styles.controls}>
                  <button type="button" aria-pressed={tap === "same"} onClick={() => tapSame(group)} disabled={locked} className={styles.choice}>
                    Same
                  </button>
                  <button
                    type="button"
                    aria-pressed={tap === "changed"}
                    onClick={() => setTaps((t) => ({ ...t, [group]: "changed" }))}
                    disabled={locked}
                    className={styles.choice}
                  >
                    Change
                  </button>
                </div>
              </div>
            )}
            {editing && <GroupEditor group={group} draft={draft} setDraft={setDraft} disabled={locked} />}
          </div>
        );
      })}

      {flags.map((f) => (
        <p key={f} className={styles.flagWarn}>
          {f} This will be flagged for the reviewer.
        </p>
      ))}

      <EnteredLaterFields
        id="briefing"
        value={later}
        onChange={setLater}
        disabled={locked}
        checkboxLabel="This briefing happened earlier"
        timeLabel="Time of the briefing"
        reasonPlaceholder="e.g. Met the supervisor before signing in"
      />
      {problem && <p className={styles.flagWarn}>{problem}</p>}
      {failed ? (
        <SaveStatus message={save.state.status === "failed" ? save.state.message : null} onRetry={() => void save.retry().then((ok) => ok && finish())} onEdit={save.reset} />
      ) : (
        <button type="button" onClick={submit} disabled={busy} className={styles.primary}>
          {busy ? "Saving…" : "Save briefing"}
        </button>
      )}
    </section>
  );
}

/** The draft fields that belong to one line of the briefing. */
function pick(d: Draft, group: BriefingGroup): Partial<Draft> {
  switch (group) {
    case "supervisor":
      return { supervisorName: d.supervisorName };
    case "containment":
      return { containment: d.containment, decon: d.decon, deconOther: d.deconOther };
    case "negativeAir":
      return { negativeAirCount: d.negativeAirCount, exhaust: d.exhaust, exhaustOther: d.exhaustOther };
    case "ppe":
      return { respirator: d.respirator, fullBodySuits: d.fullBodySuits };
    case "personalSamples":
      return { personalSamplesRequested: d.personalSamplesRequested };
  }
}
