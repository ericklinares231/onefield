"use client";
// One part of the pre-work checklist: up to 5 boxes, each OK or Problem (a
// problem needs a note). Only tapped boxes go in the report.

import { ChoiceButtons } from "@/components/choice-buttons";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { ITEM_LABEL, type ItemResult, type PreWorkItem } from "@/lib/checklists/pre-work";

export type ItemState = { result: ItemResult | null; note: string };

export function ChecklistItems(props: {
  items: PreWorkItem[];
  state: Record<string, ItemState>;
  onChange: (item: PreWorkItem, p: Partial<ItemState>) => void;
  disabled: boolean;
}) {
  return props.items.map((item) => {
    const s = props.state[item];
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
          onChange={(result) => props.onChange(item, { result: s?.result === result ? null : result })}
          disabled={props.disabled}
        />
        {s?.result && (
          <input
            aria-label={`Note for ${ITEM_LABEL[item]}`}
            value={s.note}
            onChange={(e) => props.onChange(item, { note: e.target.value })}
            disabled={props.disabled}
            placeholder={s.result === "problem" ? "What's the problem? (required)" : "Add a note in your words (optional)"}
            className={styles.input}
          />
        )}
        {s?.result === "problem" && <Flag kind="review">Problem: flagged for the reviewer.</Flag>}
      </section>
    );
  });
}
