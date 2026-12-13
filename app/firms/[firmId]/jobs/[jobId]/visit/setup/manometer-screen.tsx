"use client";
// The manometer reading (in. w.c.) as typed, or "No manometer on site". The
// app never adds a minus sign: the − / + button switches it, and a positive reading must be
// confirmed. Pass/fail is worked out here and shown with how.

import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import { Toggle } from "@/components/toggle";
import styles from "@/components/ui.module.css";
import { checkPressure, formatReading, readTypedManometer } from "@/lib/checks/pressure";

type Answer = { typed: string; noManometer: boolean; positiveOk: boolean };

export function ManometerScreen(
  props: Answer & { id: string; onChange: (p: Partial<Answer>) => void; disabled: boolean; /** Offer "No manometer on site" (not on a re-check). */ allowNone?: boolean },
) {
  const { typed, noManometer, positiveOk, onChange, disabled } = props;
  const reading = noManometer ? null : readTypedManometer(typed);
  const pressure = reading && reading.ok ? checkPressure({ reading: reading.reading }) : null;

  function flipSign() {
    const t = typed.trim();
    onChange({ typed: t.startsWith("-") ? t.slice(1) : `-${t.replace(/^\+/, "")}`, positiveOk: false });
  }

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <label htmlFor={props.id} className={styles.label}>
        Manometer (in. w.c.)
      </label>
      {!noManometer && (
        <div className={f.number}>
          <button type="button" onClick={flipSign} disabled={disabled} className={styles.choice} aria-label="Switch the reading between negative and positive">
            − / +
          </button>
          <input
            id={props.id}
            value={typed}
            onChange={(e) => onChange({ typed: e.target.value, positiveOk: false })}
            disabled={disabled}
            inputMode="decimal"
            placeholder="-0.022"
            className={styles.input}
            style={{ width: 140 }}
          />
        </div>
      )}
      {!noManometer && (
        <p className={styles.muted} style={{ margin: 0 }}>
          Readings are usually negative. Type the number, then tap − / + to make it negative (the phone&apos;s keypad has no minus key).
        </p>
      )}
      {pressure?.status === "pass" && <Flag kind="ok">{formatReading(pressure.reading)} is -0.020 or more negative: passes.</Flag>}
      {pressure?.status === "fail" && (
        <Flag kind="review">{formatReading(pressure.reading)} is less negative than -0.020: fails. Work can&apos;t be authorized.</Flag>
      )}
      {!noManometer && reading?.ok && reading.looksPositive && (
        <>
          <Flag kind="review">{formatReading(reading.reading)} is a positive reading. Did you mean negative? Tap − / + to switch, or:</Flag>
          <Toggle checked={positiveOk} onChange={(v) => onChange({ positiveOk: v })} disabled={disabled}>
            The reading really is positive
          </Toggle>
        </>
      )}
      {props.allowNone !== false && (
        <Toggle checked={noManometer} onChange={(v) => onChange({ noManometer: v })} disabled={disabled}>
          No manometer on site
        </Toggle>
      )}
      {noManometer && <Flag kind="review">Recorded as &quot;No manometer on site&quot;: work can&apos;t be authorized.</Flag>}
    </section>
  );
}
