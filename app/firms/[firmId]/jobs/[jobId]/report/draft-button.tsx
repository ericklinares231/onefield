"use client";
// "Draft the description with OneField (AI)" (or redraft it: the current text stays in
// the history, and the person confirms first because their edits are replaced).

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { draftReport } from "./actions";
import { LoadingMark } from "@/components/loading-mark";

export function DraftButton({ firmId, jobId, version, redraft }: { firmId: string; jobId: string; version: number; redraft: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await draftReport(firmId, jobId, version);
      if (r.ok) {
        setConfirm(false);
        router.refresh();
      } else setMsg(r.message);
    } catch {
      setMsg("OneField couldn't be reached. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (redraft && !confirm)
    return (
      <button type="button" className={styles.secondary} onClick={() => setConfirm(true)}>
        Redraft the whole description with OneField (AI)
      </button>
    );
  return (
    <div className={styles.stack}>
      {redraft && <Flag kind="review">This replaces the description, including any edits. The current text stays in the history.</Flag>}
      <button type="button" className={styles.primary} disabled={busy} onClick={go}>
        {busy ? <><LoadingMark onOrange />OneField is drafting… (about 20 seconds)</> : redraft ? "Yes, redraft it" : "Draft the description with OneField (AI)"}
      </button>
      {redraft && (
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => setConfirm(false)}>
          Cancel
        </button>
      )}
      {msg && <Flag kind="error">{msg}</Flag>}
    </div>
  );
}
