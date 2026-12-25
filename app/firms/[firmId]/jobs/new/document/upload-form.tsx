"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DOCUMENT_KIND_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import { MAX_DOCUMENT_BYTES, uploadJobDocument } from "@/lib/db/document-upload";
import { readDocumentAction } from "./actions";
import { Flag } from "@/components/flag";
import { LoadingMark } from "@/components/loading-mark";

type Status = "idle" | "uploading" | "reading" | "error";


export function UploadForm({ firmId }: { firmId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);
  // Once the file is uploaded, "Try again" only repeats the reading step.
  const [uploaded, setUploaded] = useState<{ file: File; path: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("file");
    const kind = String(form.get("kind") ?? "");
    if (!(file instanceof File) || file.size === 0) {
      setStatus("error");
      setMessage("Choose a PDF file first.");
      return;
    }
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setStatus("error");
      setMessage("That file isn't a PDF. Save or scan it as a PDF and try again.");
      return;
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      setStatus("error");
      setMessage("That PDF is larger than 50 MB. Upload just the pages with the material list.");
      return;
    }

    setMessage(null);
    let path = uploaded?.file === file ? uploaded.path : null;
    try {
      if (!path) {
        setStatus("uploading");
        path = await uploadJobDocument(firmId, file);
        setUploaded({ file, path });
      }
      setStatus("reading");
      const result = await readDocumentAction(firmId, { path, kind, fileName: file.name });
      if ("error" in result) {
        setStatus("error");
        setMessage(result.error);
        return;
      }
      router.push(`/firms/${firmId}/jobs/new/document/${result.documentId}`);
    } catch {
      setStatus("error");
      setMessage(
        path
          ? "The document was uploaded but couldn't be read. Check your connection and tap Try again."
          : "Not uploaded. Check your connection and tap Try again.",
      );
    }
  }

  const busy = status === "uploading" || status === "reading";

  return (
    <form onSubmit={submit} className={`${styles.card} ${styles.stack}`}>
      <div className={styles.field}>
        <label htmlFor="file" className={styles.label}>
          PDF file
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept="application/pdf,.pdf"
          required
          disabled={busy}
          className={styles.input}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="kind" className={styles.label}>
          What is it?
        </label>
        <select id="kind" name="kind" defaultValue="inspection_report" disabled={busy} className={styles.input}>
          {Object.entries(DOCUMENT_KIND_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {value === "other" ? "Other (e.g. a client email saved as PDF)" : label}
            </option>
          ))}
        </select>
      </div>

      {status === "uploading" && <Flag kind="info" role="status">Uploading…</Flag>}
      {status === "reading" && (
        <Flag kind="info" role="status">
          Reading the document… Scanned pages take about 5 seconds each, so a long report can take a minute or two.
          Keep this page open.
        </Flag>
      )}
      {status === "error" && message && (
        <Flag kind="error" role="alert">
          {message}
        </Flag>
      )}

      <button type="submit" disabled={busy} className={styles.primary}>
        {status === "error" ? "Try again" : busy ? <><LoadingMark onOrange />Working…</> : "Read document"}
      </button>
    </form>
  );
}
