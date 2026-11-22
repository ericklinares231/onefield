import "server-only";
// Reading and saving job documents (the PDF in storage plus the text read
// from each page).
import type { ExtractedRow } from "@/lib/extract/materials";
import type { PageText } from "@/lib/extract/text";
import type { CheckedJob } from "@/lib/checks/new-job";
import { isUuid } from "@/lib/checks/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type DocumentKind = "inspection_report" | "work_plan" | "other";
export const DOCUMENT_KINDS: DocumentKind[] = ["inspection_report", "work_plan", "other"];
const BUCKET = "job-documents";
/** How long a link to open a document works. */
const LINK_SECONDS = 10 * 60;

export function isDocumentKind(v: unknown): v is DocumentKind {
  return typeof v === "string" && (DOCUMENT_KINDS as string[]).includes(v);
}

/** A storage path this app made for the firm: "<firm id>/<random id>.pdf". */
export function isFirmDocumentPath(firmId: string, path: string): boolean {
  const [folder, file, ...rest] = path.split("/");
  return (
    rest.length === 0 &&
    folder === firmId &&
    typeof file === "string" &&
    file.endsWith(".pdf") &&
    isUuid(file.slice(0, -4))
  );
}

export type JobDocument = {
  id: string;
  jobId: string | null;
  kind: DocumentKind;
  fileName: string;
  storagePath: string;
  pages: PageText[];
  createdAt: string;
};

type DocumentRow = {
  id: string;
  job_id: string | null;
  kind: string;
  file_name: string;
  storage_path: string;
  pages: unknown;
  created_at: string;
};

function toDocument(row: DocumentRow): JobDocument {
  if (!isDocumentKind(row.kind)) throw new Error(`Document ${row.id} has an unknown kind`);
  if (!Array.isArray(row.pages)) throw new Error(`Document ${row.id} has no page text`);
  return {
    id: row.id,
    jobId: row.job_id,
    kind: row.kind,
    fileName: row.file_name,
    storagePath: row.storage_path,
    pages: row.pages as PageText[],
    createdAt: row.created_at,
  };
}

const COLUMNS = "id, job_id, kind, file_name, storage_path, pages, created_at";

/** Downloads an uploaded file (the signed-in person must be allowed to read it). */
export async function downloadDocumentFile(storagePath: string): Promise<Uint8Array> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.storage.from(BUCKET).download(storagePath);
  if (error) throw new Error(`Could not download the document: ${error.message}`);
  return new Uint8Array(await data.arrayBuffer());
}

/** Saves the record of an uploaded document and the text read from it. */
export async function recordDocument(
  firmId: string,
  doc: { kind: DocumentKind; fileName: string; storagePath: string; pages: PageText[] },
): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_documents")
    .insert({
      firm_id: firmId,
      kind: doc.kind,
      file_name: doc.fileName,
      storage_path: doc.storagePath,
      page_count: doc.pages.length,
      pages: doc.pages,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Could not save the document: ${error.message}`);
  return data.id;
}

/** An uploaded document not yet used to create a job, or null. */
export async function getDraftDocument(firmId: string, documentId: string): Promise<JobDocument | null> {
  if (!isUuid(documentId)) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_documents")
    .select(COLUMNS)
    .eq("firm_id", firmId)
    .eq("id", documentId)
    .is("job_id", null)
    .maybeSingle();
  if (error) throw new Error(`Could not load the document: ${error.message}`);
  return data ? toDocument(data) : null;
}

export type DocumentSummary = Pick<JobDocument, "id" | "kind" | "fileName" | "createdAt"> & {
  pageCount: number;
};

export async function listJobDocuments(firmId: string, jobId: string): Promise<DocumentSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_documents")
    .select("id, kind, file_name, page_count, created_at")
    .eq("firm_id", firmId)
    .eq("job_id", jobId)
    .order("created_at");
  if (error) throw new Error(`Could not load the job's documents: ${error.message}`);
  return data.map((row) => {
    if (!isDocumentKind(row.kind)) throw new Error(`Document ${row.id} has an unknown kind`);
    return {
      id: row.id,
      kind: row.kind,
      fileName: row.file_name,
      pageCount: row.page_count,
      createdAt: row.created_at,
    };
  });
}

/**
 * A short-lived link to open a document, or null if the signed-in person
 * can't see it (row-level security decides: office sees the firm's documents,
 * techs only those of jobs they're assigned to).
 */
export async function documentLink(firmId: string, documentId: string, page: number | null): Promise<string | null> {
  if (!isUuid(documentId)) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_documents")
    .select("storage_path")
    .eq("firm_id", firmId)
    .eq("id", documentId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the document: ${error.message}`);
  if (!data) return null;
  return signedLink(data.storage_path, page);
}

async function signedLink(storagePath: string, page: number | null): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, LINK_SECONDS);
  if (error) throw new Error(`Could not make a link to the document: ${error.message}`);
  // "#page=2" makes browsers' PDF viewers open on that page.
  return page ? `${data.signedUrl}#page=${page}` : data.signedUrl;
}

/** A material row as the office kept it on the review screen. */
export type ReviewedRow = Omit<ExtractedRow, "notes"> & {
  /** "code" only when the row is exactly what the rules read. */
  extractedBy: "code" | null;
};

/** Creates the job, attaches the document and saves the rows, all or nothing. */
export async function createJobFromDocument(
  firmId: string,
  documentId: string,
  job: CheckedJob,
  rows: ReviewedRow[],
): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_job_from_document", {
    p_firm: firmId,
    p_document: documentId,
    p_job: {
      job_type: job.jobType,
      client_name: job.clientName,
      job_number: job.jobNumber ?? "",
      address: job.address,
      state: job.state,
    },
    p_materials: rows.map((r) => ({
      work_area: r.workArea,
      material: r.material,
      asbestos_content: r.asbestosContent,
      category: r.category,
      condition: r.condition,
      locations: r.locations,
      quantity: r.quantity,
      unit: r.unit,
      source_page: r.sourcePage,
      extracted_by: r.extractedBy,
    })),
  });
  if (error) throw new Error(`Could not create the job: ${error.message}`);
  if (typeof data !== "string") throw new Error("Creating the job returned no id");
  return data;
}
