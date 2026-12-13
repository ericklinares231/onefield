"use client";
// Step 1 of 3: the supervisor briefing for one work area.
// Day 1: one question per screen, every one answered. Later days: one screen
// that starts from the previous briefing; each line is tapped Same or Change,
// and nothing saves until every line is tapped. Answers stay on the phone
// until the server confirms the save.

import { useRouter } from "next/navigation";

import { BottomBar } from "@/components/field-page";
import { Flag } from "@/components/flag";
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
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import { blankDraft, type Draft, draftFrom, draftToAnswers, GroupEditor, groupProblem } from "./briefing-editors";
import { FixProblem, useProblem } from "@/components/fix-problem";
import { PartPicker } from "@/components/part-picker";

export type PreviousBriefing = { id: string; at: string; answers: BriefingAnswers };

type Saved = {
  briefingId: string;
  draft: Draft;
  taps: Partial<Record<BriefingGroup, Confirmation>>;
  later: LaterState;
  /** Day 1: which question is on screen. */
  screen: number;
};

export function BriefingForm(props: {
  firmId: string;
  visitId: string;
  workArea: string;
  previous: PreviousBriefing | null;
  supervisorNames: string[];
  /** "Finish later" goes here (answers stay on this phone). */
  laterHref: string;
}) {
  const { firmId, visitId, workArea, previous } = props;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const stored = useDraft<Saved>(`${visitId}:${workArea.toLowerCase()}:briefing`, () => ({
    briefingId: crypto.randomUUID(),
    draft: previous ? draftFrom(previous.answers) : blankDraft(),
    taps: {},
    later: NOT_LATER,
    screen: 0,
  }));
  const { draft, taps, later, screen } = stored.value;
  const patch = (p: Partial<Saved>) => stored.setValue((s) => ({ ...s, ...p }));
  const setDraft = (update: (d: Draft) => Draft) => stored.setValue((s) => ({ ...s, draft: update(s.draft) }));
  const [problem, setProblem] = useProblem();

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;
  const finish = () => {
    stored.clear();
    // On to step 2 (today's scope).
    router.replace(`?area=${encodeURIComponent(workArea)}`);
    router.refresh();
  };

  const asAnswers = draftToAnswers(draft);
  const flags = asAnswers ? briefingFlags(asAnswers) : [];
  const groups = BRIEFING_GROUPS.filter((g) => g !== "negativeAir" || draft.containment !== "none");
  const onScreen = Math.min(screen, groups.length - 1);
  const lastScreen = !!previous || onScreen === groups.length - 1;

  function tapSame(group: BriefingGroup) {
    if (!previous) return;
    // "Same" puts that line back to the last answer.
    stored.setValue((s) => ({ ...s, draft: { ...s.draft, ...pick(draftFrom(previous.answers), group) }, taps: { ...s.taps, [group]: "same" } }));
  }

  function next() {
    setProblem(null);
    const missing = groupProblem(groups[onScreen], draft);
    if (missing) return setProblem(missing);
    patch({ screen: onScreen + 1 });
  }

  async function submit() {
    setProblem(null);
    // Parts may be skipped by jumping: open the first one still unanswered.
    if (!previous) {
      const open = groups.findIndex((g) => groupProblem(g, draft) !== null);
      if (open !== -1) {
        patch({ screen: open });
        return setProblem(groupProblem(groups[open], draft));
      }
    }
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
      briefingId: stored.value.briefingId,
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

  return (
    <>
      {stored.restored && <Flag kind="info">Your unsaved answers are back, as you left them.</Flag>}
      {previous ? (
        <Flag kind="info">
          Carried over from <LocalTime iso={previous.at} withDate />. Tap Same or Change on each line; changes go in the log.
        </Flag>
      ) : (
        <PartPicker
          parts={groups.map((g) => ({ label: GROUP_LABEL[g], done: groupProblem(g, draft) === null }))}
          current={onScreen}
          onPick={(n) => (setProblem(null), patch({ screen: n }))}
          disabled={locked}
          laterHref={props.laterHref}
        />
      )}

      {(previous ? groups : [groups[onScreen]]).map((group) => {
        const tap = taps[group];
        const editing = !previous || tap === "changed";
        return (
          <section key={group} className={`${styles.card} ${styles.stack}`}>
            <h2 className={styles.label} style={{ margin: 0 }}>
              {GROUP_LABEL[group]}
            </h2>
            {previous && (
              <>
                <span>{tap === "changed" && asAnswers ? describeGroup(asAnswers, group) : describeGroup(previous.answers, group)}</span>
                <div className={styles.choices}>
                  <button type="button" aria-pressed={tap === "same"} onClick={() => tapSame(group)} disabled={locked} className={styles.choice} style={{ flex: 1 }}>
                    Same
                  </button>
                  <button
                    type="button"
                    aria-pressed={tap === "changed"}
                    onClick={() => patch({ taps: { ...taps, [group]: "changed" } })}
                    disabled={locked}
                    className={styles.choice}
                    style={{ flex: 1 }}
                  >
                    Change
                  </button>
                </div>
              </>
            )}
            {editing && <GroupEditor group={group} draft={draft} setDraft={setDraft} disabled={locked} supervisorNames={props.supervisorNames} />}
          </section>
        );
      })}

      {lastScreen &&
        flags.map((f) => (
          <Flag key={f} kind="review">
            {f} This will be flagged for the reviewer.
          </Flag>
        ))}

      {lastScreen && (
        <EnteredLaterFields
          id="briefing"
          value={later}
          onChange={(v) => patch({ later: v })}
          disabled={locked}
          checkboxLabel="This briefing happened earlier"
          timeLabel="Time of the briefing"
          reasonPlaceholder="e.g. Met the supervisor before signing in"
        />
      )}
      <FixProblem problem={problem} />

      <BottomBar>
        {failed ? (
          <SaveStatus message={save.state.status === "failed" ? save.state.message : null} onRetry={() => void save.retry().then((ok) => ok && finish())} onEdit={save.reset} />
        ) : lastScreen ? (
          <button type="button" onClick={submit} disabled={busy} className={styles.primary}>
            {busy ? "Saving…" : "Save briefing · next: today's scope"}
          </button>
        ) : (
          <button type="button" onClick={next} className={styles.primary}>
            Next
          </button>
        )}
        {!previous && onScreen > 0 && !busy && !failed && (
          <button type="button" onClick={() => patch({ screen: onScreen - 1 })} className={styles.secondary}>
            Back: {GROUP_LABEL[groups[onScreen - 1]]}
          </button>
        )}
      </BottomBar>
    </>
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
