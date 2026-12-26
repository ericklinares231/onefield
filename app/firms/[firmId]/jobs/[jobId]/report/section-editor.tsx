"use client";
// One description section: its sentences (red when the check fails; tap one to
// see the records it came from), "Edit the text" (one box), and "Ask Claude to
// change it" (the change is shown first and saved only on Keep). Typed text
// stays on screen until the server confirms the save.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import type { CheckedSentence, SectionId } from "@/lib/reports/final-report";
import { askClaude, keepChange, type Proposal, saveSectionText } from "./actions";
import r from "./report.module.css";
import { LoadingMark } from "@/components/loading-mark";

type Props = { firmId: string; jobId: string; version: number; id: SectionId; heading: string; sentences: CheckedSentence[]; records: Record<string, string> };

export function SectionEditor({ firmId, jobId, version, id, heading, sentences, records }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "edit" | "ask">("view");
  const [text, setText] = useState(() => sentences.map((s) => s.text).join(" "));
  const [request, setRequest] = useState("");
  const [proposal, setProposal] = useState<Extract<Proposal, { ok: true }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [openProposal, setOpenProposal] = useState<number | null>(null);

  async function run(fn: () => Promise<{ ok: boolean; message?: string }>, after: () => void) {
    setBusy(true);
    setMessage(null);
    try {
      const r = await fn();
      if (r.ok) {
        after();
        router.refresh();
      } else setMessage(r.message ?? "Not saved, tap to retry.");
    } catch {
      setMessage("Not saved, tap to retry. Check the connection.");
    } finally {
      setBusy(false);
    }
  }

  async function ask() {
    setBusy(true);
    setMessage(null);
    setProposal(null);
    try {
      const r = await askClaude(firmId, jobId, id, request, version);
      if (r.ok) setProposal(r);
      else setMessage(r.message);
    } catch {
      setMessage("OneField couldn't be reached. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${styles.card} ${styles.stack}`} aria-labelledby={`h-${id}`}>
      <h3 id={`h-${id}`} className={styles.h2}>
        {heading}
      </h3>
      {mode !== "edit" && <SentenceList sentences={sentences} records={records} open={open} setOpen={setOpen} />}
      {sentences.length === 0 && mode === "view" && <p className={styles.muted}>Nothing in this section (the records don&apos;t mention it).</p>}

      {mode === "edit" && (
        <>
          <label htmlFor={`t-${id}`} className={styles.label}>
            Edit the text. Numbers must be ones in the records; to add a fact, add a note to the visit first.
          </label>
          <textarea id={`t-${id}`} rows={10} value={text} onChange={(e) => setText(e.target.value)} className={styles.input} />
          <button type="button" className={styles.primary} disabled={busy} onClick={() => run(() => saveSectionText(firmId, jobId, version, id, text), () => setMode("view"))}>
            {busy ? "Saving…" : "Save the text"}
          </button>
        </>
      )}

      {mode === "ask" && (
        <>
          <label htmlFor={`a-${id}`} className={styles.label}>
            What should OneField change? (e.g. &quot;shorten this&quot;, &quot;put the manometer problem first&quot;). It rewords; it never adds a fact.
          </label>
          <textarea id={`a-${id}`} rows={3} maxLength={1000} value={request} onChange={(e) => setRequest(e.target.value)} className={styles.input} />
          <button type="button" className={styles.primary} disabled={busy || !request.trim()} onClick={ask}>
            {busy && !proposal ? <><LoadingMark onOrange />OneField is working… (about 20 seconds)</> : "Ask OneField"}
          </button>
          {proposal && (
            <div className={styles.stack}>
              <p className={styles.label}>OneField&apos;s version (AI, not saved yet):</p>
              {proposal.note && <Flag kind="info">{proposal.note}</Flag>}
              <SentenceList sentences={proposal.sentences} records={records} open={openProposal} setOpen={setOpenProposal} />
              <button
                type="button"
                className={styles.primary}
                disabled={busy}
                onClick={() => run(() => keepChange(firmId, jobId, version, id, request, proposal.sentences.map(({ text, sources }) => ({ text, sources }))), () => {
                  setProposal(null);
                  setRequest("");
                  setMode("view");
                })}
              >
                Keep OneField&apos;s version
              </button>
              <button type="button" className={styles.secondary} disabled={busy} onClick={() => setProposal(null)}>
                Discard it
              </button>
            </div>
          )}
        </>
      )}

      {message && <Flag kind="not-saved">{message}</Flag>}

      {mode === "view" ? (
        <div className={styles.stack}>
          <button type="button" className={styles.secondary} onClick={() => { setText(sentences.map((s) => s.text).join(" ")); setMode("edit"); }}>
            Edit the text
          </button>
          <button type="button" className={styles.secondary} onClick={() => setMode("ask")}>
            Ask OneField to change it
          </button>
        </div>
      ) : (
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => { setMode("view"); setProposal(null); setMessage(null); }}>
          Back (nothing more is saved)
        </button>
      )}
    </section>
  );
}

function SentenceList({ sentences, records, open, setOpen }: { sentences: CheckedSentence[]; records: Record<string, string>; open: number | null; setOpen: (i: number | null) => void }) {
  return (
    <ol className={r.list}>
      {sentences.map((s, i) => (
        <li key={i}>
          <button type="button" className={`${r.sentence} ${s.problems.length ? r.bad : ""}`} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
            {s.text}
          </button>
          {s.problems.map((p) => (
            <Flag key={p} kind="fix">
              {p}
            </Flag>
          ))}
          {open === i && (
            <div className={r.sources}>
              {s.sources === null ? (
                <p>Written or changed by a person. Its numbers were checked against every record of this job.</p>
              ) : (
                <>
                  <p>From these records:</p>
                  <ul>
                    {s.sources.map((id) => (
                      <li key={id}>{id === "JOB" ? `The job: ${records[id] ?? ""}` : (records[id] ?? `${id} (not a record of this job)`)}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
