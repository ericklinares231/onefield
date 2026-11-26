"use client";
// The questions for each line of the briefing, and the draft they fill in.
// Nothing starts answered on day 1: no default containment, count or respirator.

import { ChoiceButtons } from "@/components/choice-buttons";
import f from "@/components/field.module.css";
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

/** What's still missing in one line of the briefing (null when it's answered). Full checks: checkBriefingAnswers. */
export function groupProblem(group: BriefingGroup, d: Draft): string | null {
  switch (group) {
    case "supervisor":
      return d.supervisorName.trim() ? null : "Enter the abatement supervisor's name.";
    case "containment":
      if (d.containment === null) return "Tap the containment.";
      if (d.containment !== "none" && d.decon === null) return "Tap the decon setup.";
      if (d.decon === "other" && !d.deconOther.trim()) return "Describe the decon setup.";
      return null;
    case "negativeAir":
      if (!/^\d{1,2}$/.test(d.negativeAirCount.trim())) return "Enter how many negative air machines (0 if none).";
      if (Number(d.negativeAirCount) > 0 && d.exhaust === null) return "Tap where the machines exhaust.";
      if (d.exhaust === "other" && !d.exhaustOther.trim()) return "Say where the machines exhaust.";
      return null;
    case "ppe":
      if (d.respirator === null) return "Tap the respirator type.";
      return d.fullBodySuits === null ? "Tap whether workers wear full-body suits." : null;
    case "personalSamples":
      return d.personalSamplesRequested === null ? "Tap whether personal samples were requested." : null;
  }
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
  /** Supervisors named in earlier briefings on this job, to tap instead of typing. */
  supervisorNames?: string[];
}) {
  const { group, draft: d, disabled } = props;
  const set = (patch: Partial<Draft>) => props.setDraft((old) => ({ ...old, ...patch }));

  switch (group) {
    case "supervisor":
      return (
        <>
          {(props.supervisorNames ?? []).length > 0 && (
            <ChoiceButtons
              label="Supervisors on this job before"
              options={(props.supervisorNames ?? []).map((n) => ({ value: n, text: n }))}
              value={d.supervisorName.trim() || null}
              onChange={(supervisorName) => set({ supervisorName })}
              disabled={disabled}
            />
          )}
          <input
            aria-label="Abatement supervisor's name"
            value={d.supervisorName}
            onChange={(e) => set({ supervisorName: e.target.value })}
            disabled={disabled}
            placeholder={(props.supervisorNames ?? []).length > 0 ? "Or type a name" : "Supervisor's name"}
            autoComplete="off"
            className={styles.input}
          />
        </>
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
          <span className={styles.label}>How many machines</span>
          <div className={f.number}>
            <button
              type="button"
              aria-label="One fewer machine"
              onClick={() => set({ negativeAirCount: String(Math.max(0, (Number(d.negativeAirCount) || 0) - 1)) })}
              disabled={disabled || !(Number(d.negativeAirCount) > 0)}
              className={styles.choice}
            >
              −
            </button>
            <input
              aria-label="Number of negative air machines"
              value={d.negativeAirCount}
              onChange={(e) => set({ negativeAirCount: e.target.value })}
              disabled={disabled}
              inputMode="numeric"
              pattern="[0-9]*"
              className={styles.input}
            />
            <button
              type="button"
              aria-label="One more machine"
              onClick={() => set({ negativeAirCount: String(Math.min(50, (/^\d+$/.test(d.negativeAirCount.trim()) ? Number(d.negativeAirCount) : -1) + 1)) })}
              disabled={disabled}
              className={styles.choice}
            >
              +
            </button>
          </div>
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
          <span className={styles.label}>Full-body protective suits?</span>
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
