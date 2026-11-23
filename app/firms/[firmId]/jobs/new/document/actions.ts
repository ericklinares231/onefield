"use server";

import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import {
  downloadDocumentFile,
  isDocumentKind,
  isFirmDocumentPath,
  recordDocument,
} from "@/lib/db/documents";
import { DocumentReadError, MAX_PAGES, readPdfPages } from "@/lib/extract/read-pages";

export type ReadResult = { documentId: string } | { error: string };

/**
 * Called after the browser has uploaded the PDF: reads every page (text or
 * scan) and saves the result. Returns the new document's id, or a message
 * to show.
 */
export async function readDocumentAction(
  firmId: string,
  upload: { path: string; kind: string; fileName: string },
): Promise<ReadResult> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);

  if (!isFirmDocumentPath(firmId, upload.path)) return { error: "That upload doesn't belong to this firm." };
  if (!isDocumentKind(upload.kind)) return { error: "Choose what kind of document this is." };
  const fileName = upload.fileName.trim().slice(0, 200);
  if (!fileName) return { error: "The file has no name." };

  let pages;
  try {
    pages = await readPdfPages(await downloadDocumentFile(upload.path));
  } catch (e) {
    if (e instanceof DocumentReadError) {
      if (e.reason === "not-pdf") return { error: "That file isn't a PDF. Save or scan it as a PDF and try again." };
      if (e.reason === "too-many-pages") {
        return { error: `That PDF is too long to read in one go (limit ${MAX_PAGES} pages). Upload just the pages with the material list.` };
      }
      if (e.reason === "scanner-failed") {
        console.error(`Document scan failed: ${e.message}`);
        return {
          error:
            "The scanner couldn't read this document right now. Tap Try again; if it keeps happening, tell us, and type the job in by hand meanwhile.",
        };
      }
      return { error: "The PDF couldn't be opened. It may be damaged or password-protected." };
    }
    throw e;
  }

  if (pages.every((p) => p.text.trim() === "")) {
    return { error: "No text could be read from that PDF. If it's a photo, try a clearer scan." };
  }

  const documentId = await recordDocument(firmId, {
    kind: upload.kind,
    fileName,
    storagePath: upload.path,
    pages,
  });
  return { documentId };
}
