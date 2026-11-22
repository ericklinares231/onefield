import "server-only";
// Reads every page of an uploaded PDF as text, on the server, without AI.
// - If a page has real text in it (made on a computer), that text is used.
// - If a page is a scan (a picture of paper), it is drawn as an image and read
//   with Tesseract, the free open-source text scanner (OCR).
// Nothing leaves our server in this step.

import path from "node:path";
import type { Worker } from "tesseract.js";
import type { PageText } from "./text";

/** Longest document we read in one go; longer ones take too long to scan. */
export const MAX_PAGES = 40;
/** A page with less real text than this is treated as a scan. */
const MIN_TEXT_CHARS = 200;
/** Scan resolution; 300 dots per inch reads small print reliably. */
const OCR_DPI = 300;

export class DocumentReadError extends Error {
  constructor(
    readonly reason: "not-pdf" | "too-many-pages" | "unreadable",
    message: string,
  ) {
    super(message);
  }
}

function isPdf(data: Uint8Array): boolean {
  // Every PDF starts with "%PDF-".
  return data.length > 5 && String.fromCharCode(...data.subarray(0, 5)) === "%PDF-";
}

async function startScanner(): Promise<Worker> {
  const { createWorker, OEM } = await import("tesseract.js");
  return createWorker("eng", OEM.LSTM_ONLY, {
    // The English language file ships inside the app (no download at run time).
    langPath: path.join(process.cwd(), "node_modules/@tesseract.js-data/eng/4.0.0_best_int"),
    gzip: true,
    cacheMethod: "none",
  });
}

export async function readPdfPages(data: Uint8Array): Promise<PageText[]> {
  if (!isPdf(data)) {
    throw new DocumentReadError("not-pdf", "The file is not a PDF");
  }
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createCanvas } = await import("@napi-rs/canvas");

  const task = pdfjs.getDocument({ data, verbosity: 0 });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (e) {
    await task.destroy();
    throw new DocumentReadError("unreadable", `The PDF could not be opened: ${String(e)}`);
  }

  let scanner: Worker | null = null;
  try {
    if (doc.numPages > MAX_PAGES) {
      throw new DocumentReadError(
        "too-many-pages",
        `The PDF has ${doc.numPages} pages; the limit is ${MAX_PAGES}`,
      );
    }
    const pages: PageText[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
        .join("");
      if (text.replace(/\s/g, "").length >= MIN_TEXT_CHARS) {
        pages.push({ page: n, text, method: "text" });
        page.cleanup();
        continue;
      }

      const viewport = page.getViewport({ scale: OCR_DPI / 72 });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({
        canvas: canvas as unknown as HTMLCanvasElement,
        canvasContext: canvas.getContext("2d") as unknown as CanvasRenderingContext2D,
        viewport,
      }).promise;
      page.cleanup();
      scanner ??= await startScanner();
      const result = await scanner.recognize(canvas.toBuffer("image/png"));
      pages.push({ page: n, text: result.data.text, method: "ocr" });
    }
    return pages;
  } finally {
    await scanner?.terminate();
    await task.destroy();
  }
}
