"use client";

import { useActionState, useState } from "react";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { PLACEHOLDERS, WORDING_FIELDS } from "@/lib/reports/firm-wording";
import { saveWording, type WordingState } from "./actions";

/** One box per paragraph; the typed text stays on screen until the server confirms the save. */
export function WordingForm({ firmId, boxes }: { firmId: string; boxes: Record<string, string> }) {
  const [state, action, pending] = useActionState<WordingState, FormData>(saveWording.bind(null, firmId), { status: "idle" });
  // Controlled boxes: React resets a form after its action runs, which would empty what was typed.
  const [values, setValues] = useState(boxes);
  const set = (key: string) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));
  return (
    <form action={action} className={styles.stack}>
      <p className={styles.muted}>
        The app fills in: {PLACEHOLDERS.map((p) => `{${p}}`).join(" ")} (the visit dates, firm name, short name, client, area, site address, the industrial hygienist,
        the number of samples and field blanks, written like &quot;three (3)&quot;). Everything else prints exactly as typed.
      </p>
      {WORDING_FIELDS.map((g) => (
        <fieldset key={g.group} className={`${styles.card} ${styles.stack}`}>
          <legend className={styles.h2}>{g.group}</legend>
          {g.fields.map((f) => (
            <div key={f.key} className={styles.stack}>
              <label htmlFor={f.key} className={styles.label}>
                {f.label}
              </label>
              {f.hint && <span className={styles.muted}>{f.hint}</span>}
              {f.long ? (
                <textarea id={f.key} name={f.key} rows={5} value={values[f.key] ?? ""} onChange={set(f.key)} className={styles.input} />
              ) : (
                <input id={f.key} name={f.key} value={values[f.key] ?? ""} onChange={set(f.key)} className={styles.input} />
              )}
            </div>
          ))}
        </fieldset>
      ))}
      {state.status === "saved" && !pending && (
        <Flag kind="ok" role="status">
          Saved. Reports use this wording from now on; signed reports keep the wording they were signed with.
        </Flag>
      )}
      {state.status === "problems" && (
        <Flag kind="fix">
          Not saved yet:
          <ul>
            {state.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Flag>
      )}
      {state.status === "error" && <Flag kind="not-saved">{state.message}</Flag>}
      <button type="submit" className={styles.primary} disabled={pending}>
        {pending ? "Saving…" : "Save the wording"}
      </button>
    </form>
  );
}
