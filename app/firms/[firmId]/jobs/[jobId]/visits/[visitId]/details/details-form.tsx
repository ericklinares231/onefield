"use client";
// Visit details (end of day): the daily report header. Address from the job,
// on-site times from the check-in and check-out taps (both editable), lunch,
// mileage and expenses tapped or typed (never left blank silently), and total
// hours worked out on screen. Saving again later adds a new version.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomBar } from "@/components/field-page";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { checkDetails, describeHours, type DetailsInput } from "@/lib/checks/visit-details";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import { SaveStatus } from "@/components/save-status";
import { FixProblem } from "@/components/fix-problem";

type Saved = { detailsId: string; input: DetailsInput; lunchOther: boolean };

const two = (n: number) => String(n).padStart(2, "0");
/** A stored time as "HH:MM" on this phone. */
const phoneClock = (iso: string) => {
  const d = new Date(iso);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};

export function DetailsForm(props: {
  firmId: string;
  visitId: string;
  doneHref: string;
  jobAddress: string;
  checkedInAt: string;
  checkedOutAt: string;
  latest: { id: string; input: DetailsInput } | null;
}) {
  const { firmId, visitId, latest } = props;
  const router = useRouter();
  const save = useFieldSave(firmId);
  const stored = useDraft<Saved>(`${visitId}:details:${latest?.id ?? "new"}`, () => ({
    detailsId: crypto.randomUUID(),
    input: latest?.input ?? {
      address: props.jobAddress,
      from: phoneClock(props.checkedInAt),
      to: phoneClock(props.checkedOutAt),
      lunch: null,
      mileage: "",
      expenses: "",
    },
    lunchOther: latest ? ![0, 30, 60].includes(latest.input.lunch ?? -1) : false,
  }));
  const d = stored.value.input;
  const set = (p: Partial<DetailsInput>) => stored.setValue((s) => ({ ...s, input: { ...s.input, ...p } }));
  const [problem, setProblem] = useState<string | null>(null);
  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const locked = busy || failed;

  const checked = checkDetails(d);
  const finish = () => {
    stored.clear();
    router.push(props.doneHref);
  };

  async function submit() {
    setProblem(null);
    if (!checked.ok) return setProblem(checked.problem);
    const ok = await save.run({
      type: "save-visit-details",
      detailsId: stored.value.detailsId,
      visitId,
      basedOn: latest?.id ?? null,
      tappedAt: new Date().toISOString(),
      utcOffsetMinutes: -new Date().getTimezoneOffset(),
      input: d,
    });
    if (ok) finish();
  }

  const amount = (key: "mileage" | "expenses", label: string, placeholder: string) => (
    <section className={`${styles.card} ${styles.stack}`}>
      <label htmlFor={key} className={styles.label}>{label}</label>
      <input
        id={key}
        value={d[key] === "none" ? "" : d[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        disabled={locked}
        inputMode="decimal"
        placeholder={d[key] === "none" ? "None" : placeholder}
        className={styles.input}
      />
      <button type="button" aria-pressed={d[key] === "none"} onClick={() => set({ [key]: d[key] === "none" ? "" : "none" })} disabled={locked} className={styles.choice}>
        None
      </button>
    </section>
  );

  return (
    <>
      {stored.restored && <Flag kind="info">Your unsaved answers are back, as you left them.</Flag>}
      <section className={`${styles.card} ${styles.stack}`}>
        <label htmlFor="address" className={styles.label}>Job address</label>
        <input id="address" value={d.address} onChange={(e) => set({ address: e.target.value })} disabled={locked} maxLength={200} className={styles.input} />
        <span className={styles.muted}>From the job. Correct it if it&apos;s wrong; the reviewer sees the change.</span>
      </section>

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>On site</h2>
        <div className={f.pair}>
          <div className={styles.field}>
            <label htmlFor="from" className={styles.label}>From</label>
            <input id="from" type="time" value={d.from} onChange={(e) => set({ from: e.target.value })} disabled={locked} className={styles.input} />
          </div>
          <div className={styles.field}>
            <label htmlFor="to" className={styles.label}>To</label>
            <input id="to" type="time" value={d.to} onChange={(e) => set({ to: e.target.value })} disabled={locked} className={styles.input} />
          </div>
        </div>
        <span className={styles.muted}>From your check-in and check-out taps. Change them if you tapped late.</span>
      </section>

      <section className={`${styles.card} ${styles.stack}`}>
        <h2 className={styles.h2}>Lunch</h2>
        <div className={f.pair} role="group" aria-label="Lunch">
          {[
            { text: "No lunch", value: 0 },
            { text: "30 min", value: 30 },
            { text: "60 min", value: 60 },
          ].map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={!stored.value.lunchOther && d.lunch === o.value}
              onClick={() => stored.setValue((s) => ({ ...s, lunchOther: false, input: { ...s.input, lunch: o.value } }))}
              disabled={locked}
              className={styles.choice}
            >
              {o.text}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={stored.value.lunchOther}
            onClick={() => stored.setValue((s) => ({ ...s, lunchOther: true, input: { ...s.input, lunch: null } }))}
            disabled={locked}
            className={styles.choice}
          >
            Other
          </button>
        </div>
        {stored.value.lunchOther && (
          <input
            aria-label="Lunch minutes"
            value={d.lunch === null ? "" : String(d.lunch)}
            onChange={(e) => set({ lunch: /^\d{1,3}$/.test(e.target.value.trim()) ? Number(e.target.value.trim()) : null })}
            disabled={locked}
            inputMode="numeric"
            placeholder="Minutes, e.g. 45"
            className={styles.input}
          />
        )}
      </section>

      {amount("mileage", "Mileage (miles)", "e.g. 42")}
      {amount("expenses", "Expenses ($)", "e.g. 45.20")}

      {checked.ok ? (
        <Flag kind="ok">
          <strong>Total hours: {(checked.details.workedMinutes / 60).toFixed(1)}</strong> ·{" "}
          {describeHours(checked.details.from, checked.details.to, checked.details.lunch)}
        </Flag>
      ) : (
        <Flag kind="info">Total hours appear here once the times and lunch are filled in.</Flag>
      )}
      {problem && <FixProblem>{problem}</FixProblem>}

      <BottomBar>
        {failed && save.state.status === "failed" ? (
          <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok && finish())} onEdit={save.reset} />
        ) : (
          <button type="button" onClick={submit} disabled={busy} className={styles.primary}>
            {busy ? "Saving…" : latest ? "Save changes · see the day" : "Save visit details · see the day"}
          </button>
        )}
      </BottomBar>
    </>
  );
}
