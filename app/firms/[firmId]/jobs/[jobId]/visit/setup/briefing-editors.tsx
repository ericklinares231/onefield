"use client";
// The questions for each line of the briefing, and the draft they fill in.
// Nothing starts answered on day 1: no default containment, count or respirator.

import { ChoiceButtons } from "@/components/choice-buttons";
import styles from "@/components/ui.module.css";
import {
  type BriefingAnswers,
  type BriefingGroup,
  type Containment,
  CONTAINMENT_LABEL,
  type Decon,
  type Exhaust,
  type Respirator,
  RESPIRATOR_LABEL,
} from "@/lib/checks/briefing";

export type Draft = {
  supervisorName: string;
  containment: Containment | null;
  decon: Decon | null;
  deconOther: string;
  /** As typed. */
  negativeAirCount: string;
  exhaust: Exhaust | null;
  exhaustOther: string;
  respirator: Respirator | null;
  fullBodySuits: boolean | null;
  personalSamplesRequested: boolean | null;
};

export function blankDraft(): Draft {
  return {
    supervisorName: "",
    containment: null,
    decon: null,
    deconOther: "",
    negativeAirCount: "",
    exhaust: null,
    exhaustOther: "",
    respirator: null,
    fullBodySuits: null,
    personalSamplesRequested: null,
  };
}

export function draftFrom(a: BriefingAnswers): Draft {
  return {
    supervisorName: a.supervisorName,
    containment: a.containment,
    decon: a.decon,
    deconOther: a.deconOther ?? "",
    negativeAirCount: a.negativeAirCount === null ? "" : String(a.negativeAirCount),
    exhaust: a.exhaust,
    exhaustOther: a.exhaustOther ?? "",
    respirator: a.respirator,
    fullBodySuits: a.fullBodySuits,
    personalSamplesRequested: a.personalSamplesRequested,
  };
}

/** The answers, or null while a one-tap question is still unanswered. Full checks: checkBriefingAnswers. */
export function draftToAnswers(d: Draft): BriefingAnswers | null {
  if (d.containment === null || d.respirator === null || d.fullBodySuits === null || d.personalSamplesRequested === null) {
    return null;
  }
  const count = /^\d{1,2}$/.test(d.negativeAirCount.trim()) ? Number(d.negativeAirCount.trim()) : null;
  return {
    supervisorName: d.supervisorName,
    containment: d.containment,
    decon: d.decon,
    deconOther: d.deconOther.trim() || null,
    negativeAirCount: count,
    exhaust: d.exhaust,
    exhaustOther: d.exhaustOther.trim() || null,
    respirator: d.respirator,
    fullBodySuits: d.fullBodySuits,
    personalSamplesRequested: d.personalSamplesRequested,
  };
}

const YES_NO = [
  { value: true, text: "Yes" },
  { value: false, text: "No" },
];

export function GroupEditor(props: {
  group: BriefingGroup;
  draft: Draft;
  setDraft: (update: (d: Draft) => Draft) => void;
  disabled: boolean;
}) {
  const { group, draft: d, disabled } = props;
  const set = (patch: Partial<Draft>) => props.setDraft((old) => ({ ...old, ...patch }));

  switch (group) {
    case "supervisor":
      return (
        <input
          aria-label="Abatement supervisor's name"
          value={d.supervisorName}
          onChange={(e) => set({ supervisorName: e.target.value })}
          disabled={disabled}
          placeholder="Supervisor's name"
          autoComplete="off"
          className={styles.input}
        />
      );
    case "containment":
      return (
        <>
          <ChoiceButtons
            label="Containment"
            options={(Object.keys(CONTAINMENT_LABEL) as Containment[]).map((c) => ({ value: c, text: CONTAINMENT_LABEL[c] }))}
            value={d.containment}
            onChange={(containment) => set({ containment })}
            disabled={disabled}
          />
          {d.containment !== null && d.containment !== "none" && (
            <>
              <ChoiceButtons
                label="Decon"
                options={[
                  { value: "three_stage" as Decon, text: "Three-stage decon" },
                  { value: "other" as Decon, text: "Other decon" },
                ]}
                value={d.decon}
                onChange={(decon) => set({ decon })}
                disabled={disabled}
              />
              {d.decon === "other" && (
                <input
                  aria-label="Describe the decon setup"
                  value={d.deconOther}
                  onChange={(e) => set({ deconOther: e.target.value })}
                  disabled={disabled}
                  placeholder="Describe the decon setup"
                  className={styles.input}
                />
              )}
            </>
          )}
        </>
      );
    case "negativeAir":
      return (
        <>
          <label className={styles.inline}>
            How many machines
            <input
              aria-label="Number of negative air machines"
              value={d.negativeAirCount}
              onChange={(e) => set({ negativeAirCount: e.target.value })}
              disabled={disabled}
              inputMode="numeric"
              pattern="[0-9]*"
              className={styles.input}
              style={{ width: 80, textAlign: "right" }}
            />
          </label>
          {/^\d+$/.test(d.negativeAirCount.trim()) && Number(d.negativeAirCount) > 0 && (
            <>
              <ChoiceButtons
                label="Where the machines exhaust"
                options={[
                  { value: "exterior" as Exhaust, text: "Exhaust to the exterior" },
                  { value: "other" as Exhaust, text: "Somewhere else" },
                ]}
                value={d.exhaust}
                onChange={(exhaust) => set({ exhaust })}
                disabled={disabled}
              />
              {d.exhaust === "other" && (
                <input
                  aria-label="Where the machines exhaust"
                  value={d.exhaustOther}
                  onChange={(e) => set({ exhaustOther: e.target.value })}
                  disabled={disabled}
                  placeholder="Where they exhaust"
                  className={styles.input}
                />
              )}
            </>
          )}
        </>
      );
    case "ppe":
      return (
        <>
          <ChoiceButtons
            label="Respirator type"
            options={(Object.keys(RESPIRATOR_LABEL) as Respirator[]).map((r) => ({ value: r, text: RESPIRATOR_LABEL[r] }))}
            value={d.respirator}
            onChange={(respirator) => set({ respirator })}
            disabled={disabled}
          />
          <span className={styles.muted}>Full-body protective suits?</span>
          <ChoiceButtons label="Full-body suits" options={YES_NO} value={d.fullBodySuits} onChange={(fullBodySuits) => set({ fullBodySuits })} disabled={disabled} />
        </>
      );
    case "personalSamples":
      return (
        <ChoiceButtons
          label="Personal samples requested"
          options={YES_NO}
          value={d.personalSamplesRequested}
          onChange={(personalSamplesRequested) => set({ personalSamplesRequested })}
          disabled={disabled}
        />
      );
  }
}
