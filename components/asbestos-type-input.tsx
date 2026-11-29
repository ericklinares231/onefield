"use client";
// "Asbestos type and %" box with an N/A button beside it (not applicable).
// Tapping N/A fills in "N/A"; typing a type replaces it. Works inside a plain
// form (give it a name) or with the caller holding the value.
import { useState } from "react";
import { isNotApplicable, NOT_APPLICABLE } from "@/lib/checks/asbestos-type";
import styles from "./ui.module.css";

type Props = {
  id: string;
  /** Form field name, when the box is part of a plain form. */
  name?: string;
  /** The caller's value; leave out to let the box keep its own. */
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
};

export function AsbestosTypeInput({ id, name, value, onChange, disabled, placeholder = "e.g. 2–8% chrysotile" }: Props) {
  const [own, setOwn] = useState("");
  const current = value ?? own;
  const set = (v: string) => {
    if (value === undefined) setOwn(v);
    onChange?.(v);
  };
  const na = isNotApplicable(current);

  return (
    <div className={styles.inline}>
      <input
        id={id}
        name={name}
        value={current}
        onChange={(e) => set(e.target.value)}
        disabled={disabled}
        maxLength={200}
        placeholder={placeholder}
        className={styles.input}
        style={{ minWidth: 0, flex: 1 }}
      />
      <button
        type="button"
        aria-pressed={na}
        aria-label="Asbestos type not applicable"
        onClick={() => set(na ? "" : NOT_APPLICABLE)}
        disabled={disabled}
        className={styles.choice}
      >
        N/A
      </button>
    </div>
  );
}
