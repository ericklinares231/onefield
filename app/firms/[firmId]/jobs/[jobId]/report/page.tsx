import Link from "next/link";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { listReportVersions } from "@/lib/db/final-reports";
import type { Block } from "@/lib/reports/final-report";
import { loadReportContext } from "./context";
import { DraftButton } from "./draft-button";
import { LetterForm } from "./letter-form";
import { SectionEditor } from "./section-editor";
import { VisitChoices } from "./visit-choices";
import { FinalSignPanel } from "./final-sign-panel";
import { loadFinalSigning } from "./signing";
import { recordFinalReportSent } from "./sign-actions";
import { signedText } from "@/lib/reports/signoff";

// Claude takes about 20 seconds to draft; the actions on this page may run up to a minute.
export const maxDuration = 60;

const KIND_TEXT = { draft: "had OneField (AI) draft the description", edit: "edited the text", change: "kept a change asked of OneField (AI)", letter: "saved the letter" } as const;

/** The job's final report: what's missing, the letter, the description (edit or ask Claude), the locked parts, and the history. */
export default async function FinalReportPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/[jobId]/report">) {
  const { firmId, jobId } = await params;
  const fromDashboard = (await searchParams).from === "dashboard";
  const ctx = await loadReportContext(firmId, jobId);
  const version = ctx.stored?.version ?? 0;
  const [history, signing] = await Promise.all([ctx.stored ? listReportVersions(firmId, ctx.stored.id) : Promise.resolve([]), loadFinalSigning(ctx)]);
  const here = `/firms/${firmId}/jobs/${jobId}/report`;
  const records = Object.fromEntries(ctx.records);
  const problems = [...ctx.sourceProblems, ...ctx.report.problems];
  const canDraft = ctx.sourceProblems.length === 0 && ctx.input.visits.length > 0;

  return (
    <main className={styles.page}>
      <Link href={fromDashboard ? `/firms/${firmId}` : `/firms/${firmId}/jobs/${jobId}`} className={styles.back}>
        {fromDashboard ? "← Dashboard" : "← The job"}
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{ctx.job.address}</p>
        <h1 className={styles.title}>Final report</h1>
      </header>

      {problems.length > 0 ? (
        <Flag kind="review">
          Before it can be signed:
          <ul>
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Flag>
      ) : (
        <Flag kind="ok">Nothing is missing. A reviewer can read it and sign it.</Flag>
      )}

      {ctx.report.reviewFlags.length > 0 && (
        <Flag kind="review">
          For the reviewer (doesn&apos;t stop signing):
          <ul>
            {ctx.report.reviewFlags.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </Flag>
      )}

      <VisitChoices firmId={firmId} jobId={jobId} notes={ctx.visitNotes} isOffice={ctx.firm.role !== "tech"} />

      <LetterForm firmId={firmId} jobId={jobId} version={version} letter={ctx.stored?.letter ?? null} />

      <section className={styles.stack}>
        <h2 className={styles.h2}>The report</h2>
        <p className={styles.muted}>
          Grey parts come from the firm&apos;s wording and the signed data sheets: they change only through Report wording or the records. The description is
          OneField&apos;s draft (AI) from the signed daily logs; tap a sentence to see where it came from.
        </p>
        {canDraft && !ctx.stored?.sections && <DraftButton firmId={firmId} jobId={jobId} version={version} redraft={false} />}
        {ctx.report.blocks.map((b, i) => (
          <ReportBlock key={i} block={b} firmId={firmId} jobId={jobId} version={version} records={records} />
        ))}
        {canDraft && ctx.stored?.sections && <DraftButton firmId={firmId} jobId={jobId} version={version} redraft />}
      </section>

      <FinalSignPanel
        firmId={firmId}
        jobId={jobId}
        version={version}
        hash={signing.hash}
        blockers={signing.blockers}
        isOffice={signing.isOffice}
        latest={signing.latest ? { signedAt: signing.latest.signedAt, by: signing.latest.signerName } : null}
        current={signing.current}
        signer={{ name: signing.name, titles: signing.titles, signature: signing.preview, hasSignature: signing.hasSignature }}
        signatureHref={`/signature?back=${encodeURIComponent(here)}`}
        nameHref={`/your-name?next=${encodeURIComponent(here)}`}
        signedCopies={signing.signoffs.map((s) => ({ id: s.id, signedAt: s.signedAt, by: s.signerName, wordHref: `${here}/file?signoff=${s.id}` }))}
        send={
          signing.isOffice && signing.current && signing.latest
            ? {
                record: recordFinalReportSent.bind(null, firmId, jobId, signing.latest.id),
                pdfHref: `${here}/file?signoff=${signing.latest.id}&format=pdf`,
                subject: `Final report: ${ctx.job.address}, ${signedText(signing.latest.signedAt, signing.latest.utcOffsetMinutes).replace(/^signed /, "").replace(/ \d{2}:\d{2}$/, "")}`,
              }
            : null
        }
        sent={signing.sent === undefined ? undefined : (signing.sent?.map((x) => ({ id: x.id, at: x.sharedAt, by: x.by, how: x.method })) ?? null)}
      />

      {history.length > 0 && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>History</h2>
          <ul className={styles.list}>
            {history.map((h) => (
              <li key={h.version} className={styles.itemCard}>
                <span>
                  Version {h.version}: {h.by} {KIND_TEXT[h.kind]}, <LocalTime iso={h.savedAt} withDate />
                </span>
                {h.request && <span className={styles.muted}>Asked: &quot;{h.request}&quot;</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function ReportBlock({ block: b, firmId, jobId, version, records }: { block: Block; firmId: string; jobId: string; version: number; records: Record<string, string> }) {
  const locked = `${styles.card} ${styles.muted}`;
  switch (b.kind) {
    case "section":
      return <SectionEditor firmId={firmId} jobId={jobId} version={version} id={b.id} heading={b.heading} sentences={b.sentences} records={records} />;
    case "letterhead":
      return (
        <div className={locked}>
          <strong>{b.firmName}</strong>
          <br />
          {b.contactLine}
        </div>
      );
    case "lines":
      return <div className={locked}>{b.lines.map((l, i) => <div key={i}>{l}</div>)}</div>;
    case "heading":
      return <h3 className={styles.h2}>{b.text}</h3>;
    case "para":
      return <p className={locked}>{b.text}</p>;
    case "table":
      return (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>{b.columns.map((c) => <th key={c}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "signature":
      return <p className={locked}>Sincerely, the reviewer&apos;s signature, name and titles (added when signed).</p>;
    case "pagebreak":
      return <hr />;
  }
}
