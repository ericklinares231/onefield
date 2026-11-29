"use client";
// "Asbestos type and %" box with an N/A button beside it (not applicable).
// N/A only fills an empty box: it never replaces a result that's already
// there (clear the box first). Tapping it again empties the box. The text is
// saved exactly as it stands. Works inside a plain form (give it a name: it
// clears when the form resets after saving) or with the caller holding the value.
import { useEffect, useRef, useState } from "react";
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
  /** Typing limit, when the form has one. */
  maxLength?: number;
  placeholder?: string;
};

export function AsbestosTypeInput({ id, name, value, onChange, disabled, maxLength, placeholder = "e.g. 2–8% chrysotile" }: Props) {
  const [own, setOwn] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const current = value ?? own;
  const set = (v: string) => {
    if (value === undefined) setOwn(v);
    onChange?.(v);
  };

  // A plain form is reset after a successful save: start the next material empty.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form || value !== undefined) return;
    const clear = () => setOwn("");
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, [value]);

  const na = isNotApplicable(current);
  const hasOther = current.trim() !== "" && !na;

  return (
    <div className={styles.stack}>
      <div className={styles.inline}>
        <input
          ref={ref}
          id={id}
          name={name}
          value={current}
          onChange={(e) => set(e.target.value)}
          disabled={disabled}
          maxLength={maxLength}
          placeholder={placeholder}
          className={styles.input}
          style={{ minWidth: 0, flex: 1 }}
        />
        <button
          type="button"
          aria-pressed={na}
          aria-label="Asbestos type not applicable"
          onClick={() => set(na ? "" : NOT_APPLICABLE)}
          disabled={disabled || hasOther}
          className={styles.choice}
        >
          N/A
        </button>
      </div>
      {hasOther && !disabled && <span className={styles.muted}>To mark N/A, clear the box first.</span>}
    </div>
  );
}
