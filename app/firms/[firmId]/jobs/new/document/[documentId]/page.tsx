import Link from "next/link";
import { notFound } from "next/navigation";
import { DOCUMENT_KIND_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import { getDraftDocument } from "@/lib/db/documents";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { findJobFields, type Found } from "@/lib/extract/job-fields";
import { findMaterials } from "@/lib/extract/materials";
import { ReviewForm } from "./review-form";
import type { ReviewJobFields, ReviewRowInput } from "./review-types";

function hint(found: Found<unknown>): string {
  return found ? `From page ${found.page}` : "Not found in document; please type it";
}

export default async function ReviewDocumentPage({
  params,
}: PageProps<"/firms/[firmId]/jobs/new/document/[documentId]">) {
  const { firmId, documentId } = await params;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  const doc = await getDraftDocument(firmId, documentId);
  if (!doc) notFound();

  const fields = findJobFields(doc.pages);
  const read = findMaterials(doc.pages);
  const fileLink = `/firms/${firmId}/documents/${doc.id}`;
  const scanned = doc.pages.filter((p) => p.method === "ocr").length;

  const job: ReviewJobFields = {
    jobType: fields.jobType?.value ?? "",
    clientName: "",
    jobNumber: "",
    address: fields.address?.value ?? "",
    state: fields.state?.value ?? "",
  };
  const jobHints: Record<keyof ReviewJobFields, string> = {
    jobType: hint(fields.jobType),
    clientName: "Not in an inspection report; please type it",
    jobNumber: "Your firm's own number, if you use one",
    address: hint(fields.address),
    state: hint(fields.state),
  };
  const rows: ReviewRowInput[] = read.map((r, index) => ({
    index,
    // Trace (<1%) samples start unticked: the reviewer decides whether to keep them.
    keep: !/^Trace/i.test(r.asbestosContent ?? ""),
    workArea: r.workArea ?? "",
    material: r.material,
    asbestosContent: r.asbestosContent ?? "",
    category: r.category ?? "",
    condition: r.condition ?? "",
    locations: r.locations ?? "",
    quantity: r.quantity === null ? "" : String(r.quantity),
    unit: r.unit ?? "",
  }));
  const rowInfo = read.map((r) => ({
    page: r.sourcePage,
    pageLink: `${fileLink}?page=${r.sourcePage}`,
    notes: r.notes,
  }));
  const materialCount = new Set(read.map((r) => r.material)).size;

  return (
    <main className={styles.page}>
      <Link href={`/firms/${firmId}/jobs/new/document`} className={styles.back}>
        ← Upload a different document
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{firm.firmName}</p>
        <h1 className={styles.title}>Check and create the job</h1>
      </header>
      <section className={`${styles.card} ${styles.stack}`}>
        <p style={{ margin: 0 }}>
          <strong>{DOCUMENT_KIND_LABEL[doc.kind]}</strong>: {doc.fileName} ({doc.pages.length} page
          {doc.pages.length === 1 ? "" : "s"}
          {scanned > 0 ? `, ${scanned} scanned` : ""}).{" "}
          <a href={fileLink} target="_blank" rel="noreferrer">
            Open the PDF ↗
          </a>
        </p>
        <p className={styles.muted}>
          Found {materialCount} material{materialCount === 1 ? "" : "s"} in {read.length} row
          {read.length === 1 ? "" : "s"} (one row per quantity the document lists, or one per sample in a survey). Trace
          samples start unticked. The app copied what is printed
          and guessed nothing. Check each row against its page; fix or untick anything that&apos;s wrong.
          {scanned > 0 ? " Scanned pages can misread small marks, so check floor numbers and names." : ""}
        </p>
      </section>
      <ReviewForm firmId={firmId} documentId={doc.id} job={job} jobHints={jobHints} rows={rows} rowInfo={rowInfo} />
    </main>
  );
}
