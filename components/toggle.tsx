"use client";
// A big on/off answer (60 px, the whole row taps) instead of a tiny tick box,
// for gloved hands: "This happened earlier", "No manometer on site", or
// picking a material for today's scope.
import type { ReactNode } from "react";
import f from "./field.module.css";

export function Toggle(props: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
  /** A second line in plain grey (location, quantity). */
  hint?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.checked}
      onClick={() => props.onChange(!props.checked)}
      disabled={props.disabled}
      className={f.toggle}
    >
      <span className={f.toggleBox} aria-hidden="true">
        {props.checked && (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7" />
          </svg>
        )}
      </span>
      <span className={f.toggleText}>
        <span>{props.children}</span>
        {props.hint && <span className={f.toggleHint}>{props.hint}</span>}
      </span>
    </button>
  );
}
