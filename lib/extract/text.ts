// Cleaning up the text read from a document's pages before the rules in this
// folder look for job details and materials. Pure functions, no database.

/** One page of a document, as read by read-pages.ts. */
export type PageText = {
  page: number;
  text: string;
  /** "text" = the PDF had real text; "ocr" = the page was a scan and was read as an image. */
  method: "text" | "ocr";
};

/** One line of text and the page it came from. */
export type PageLine = { page: number; text: string };

/** Compares lines ignoring stray marks at the end ("March 30, 2026 :"). */
function lineKey(line: string): string {
  return line.trim().replace(/[\s:.,;~*|]+$/, "");
}

const ORDINAL_SUFFIX: Record<string, string> = { "1": "st", "2": "nd", "3": "rd" };

/**
 * Scans often misread floor numbers ("1*", "3\"", "4®" for 1st, 3rd, 4th).
 * A single digit followed by one of those marks, shortly before the word
 * "floor", is turned back into an ordinal. Nothing else is touched.
 */
export function fixFloorOrdinals(text: string): string {
  return text.replace(/\b([1-9])\s?[*"™®%“”°](?=[^.%]{0,25}\bfloors?\b)/gi, (_m, d: string) => {
    return `${d}${ORDINAL_SUFFIX[d] ?? "th"}`;
  });
}

/**
 * Lines that repeat at the top of several pages (the report title, the
 * address, the date) and "Page 4" markers are page furniture, not content.
 * Returns the remaining lines with their page numbers, in order.
 */
export function contentLines(pages: PageText[]): PageLine[] {
  const topLines = pages.map(
    (p) =>
      new Set(
        p.text
          .split("\n")
          .map(lineKey)
          .filter((l) => l.length > 0)
          .slice(0, 8),
      ),
  );
  const repeated = new Set<string>();
  if (pages.length > 1) {
    const counts = new Map<string, number>();
    for (const set of topLines) {
      for (const line of set) counts.set(line, (counts.get(line) ?? 0) + 1);
    }
    for (const [line, n] of counts) if (n >= 2) repeated.add(line);
  }

  const out: PageLine[] = [];
  for (const p of pages) {
    for (const raw of p.text.split("\n")) {
      const line = raw.trim();
      if (repeated.has(lineKey(line))) continue;
      if (/^page\s+\d+\b\W*$/i.test(line)) continue;
      // Stray marks from logos, stamps and margins ("~~", "eC", "i"); a lab's
      // "NAD" (no asbestos detected) is a result, not a mark, so it stays.
      if (line.length > 0 && line.length <= 3 && !/\d/.test(line) && !/^NAD$/i.test(line)) continue;
      out.push({ page: p.page, text: line });
    }
  }
  return out;
}

/** Joins wrapped lines into one string; a word split with "-" at a line end is rejoined. */
export function joinLines(lines: string[]): string {
  let out = "";
  for (const line of lines) {
    if (out.endsWith("-") && /^[a-z]/.test(line)) {
      out += line;
    } else {
      out += (out ? " " : "") + line;
    }
  }
  return out.replace(/\s+/g, " ").trim();
}
