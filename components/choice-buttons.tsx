"use client";
// A row of big one-tap answer buttons (Full / Mini / None, Yes / No).
// Nothing is picked until the tech taps: there is no default answer.
import styles from "./ui.module.css";

export function ChoiceButtons<T extends string | boolean>(props: {
  label: string;
  options: { value: T; text: string; warn?: boolean }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Share the row equally (OK / Problem side by side). */
  fill?: boolean;
}) {
  return (
    <div role="group" aria-label={props.label} className={styles.choices}>
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={props.value === o.value}
          onClick={() => props.onChange(o.value)}
          disabled={props.disabled}
          className={`${styles.choice} ${o.warn ? styles.choiceWarn : ""}`}
          style={props.fill ? { flex: "1 1 0" } : undefined}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}
