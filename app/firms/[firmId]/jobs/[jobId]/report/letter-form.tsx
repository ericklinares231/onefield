"use client";
// The letter's own facts: report date, who it goes to, greeting, and the area
// ("the residence"). Kept on screen until the server confirms the save.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import type { LetterFacts } from "@/lib/reports/final-report";
import { saveLetter } from "./actions";

export function LetterForm({ firmId, jobId, version, letter }: { firmId: string; jobId: string; version: number; letter: LetterFacts | null }) {
  const router = useRouter();
  const [date, setDate] = useState(letter?.reportDate ?? "");
  const [to, setTo] = useState((letter?.recipient ?? []).join("\n"));
  const [greeting, setGreeting] = useState(letter?.greeting ?? "");
  const [area, setArea] = useState(letter?.area ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await saveLetter(firmId, jobId, version, { reportDate: date, recipient: to.split("\n"), greeting, area });
      if (r.ok) {
        setMsg({ ok: true, text: "Saved." });
        router.refresh();
      } else setMsg({ ok: false, text: r.message });
    } catch {
      setMsg({ ok: false, text: "Not saved, tap to retry. Check the connection." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>The letter</h2>
      <label htmlFor="l-date" className={styles.label}>
        Report date
      </label>
      <input id="l-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={styles.input} />
      <label htmlFor="l-to" className={styles.label}>
        To (one line each: name and title, company, street, city)
      </label>
      <textarea id="l-to" rows={4} value={to} onChange={(e) => setTo(e.target.value)} className={styles.input} />
      <label htmlFor="l-greeting" className={styles.label}>
        Greeting (e.g. Dear Contact:)
      </label>
      <input id="l-greeting" value={greeting} onChange={(e) => setGreeting(e.target.value)} className={styles.input} />
      <label htmlFor="l-area" className={styles.label}>
        The area, as the letter says it (e.g. the residence)
      </label>
      <input id="l-area" value={area} onChange={(e) => setArea(e.target.value)} className={styles.input} />
      {msg && (msg.ok ? <Flag kind="ok" role="status">{msg.text}</Flag> : <Flag kind="not-saved">{msg.text}</Flag>)}
      <button type="button" className={styles.primary} disabled={busy} onClick={save}>
        {busy ? "Saving…" : "Save the letter"}
      </button>
    </section>
  );
}
