// Reads the list of asbestos-containing materials out of an inspection
// report's text. Each material in a report is a paragraph that starts with
// its name and a colon ("Duct Wrap Mastic - White: 2% ... was detected ...").
// From each paragraph the rules copy the asbestos content, category,
// condition, and every "approximately N square/linear feet ..." quantity.
//
// The rules only copy what is printed. Nothing is estimated or added up here
// (totals are in lib/calc/material-totals.ts), and anything missing is left
// empty with a note for the reviewer.

import type { MaterialCategory } from "@/lib/checks/job-setup";
import type { MaterialUnit } from "@/lib/db/materials";
import { contentLines, fixFloorOrdinals, joinLines, type PageText } from "./text";

/** One row for the material list, as read from the document. */
export type ExtractedRow = {
  material: string;
  asbestosContent: string | null;
  category: MaterialCategory | null;
  condition: string | null;
  locations: string | null;
  quantity: number | null;
  unit: MaterialUnit | null;
  /** Only filled in when the location names exactly one floor. */
  workArea: string | null;
  sourcePage: number;
  /** Things the reviewer should look at, in plain words. */
  notes: string[];
};

type Paragraph = { page: number; text: string };

// "Name - Color: rest of the sentence". The name starts with a capital or a
// digit, has no period or comma, and something must follow the colon.
const ENTRY_START =
  /^(?:[^\w\s"']{1,3}\s*|[oe]\s+)?([A-Z0-9][^:.,]{1,80}?)\s*:\s+(\S.*)$/;
// A heading line such as "Asbestos Requirements and Recommendations :".
const HEADING = /^[A-Z][^.]{2,80}:\s*$/;

function endsSentence(text: string): boolean {
  // OCR sometimes leaves a stray mark after the period ("nail hangers. i").
  return /[.;]["”']?(\s+\S{1,2})?\s*$/.test(text);
}

/** Splits the document into material paragraphs (with the page each starts on). */
function findParagraphs(pages: PageText[]): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  let current: { page: number; lines: string[] } | null = null;
  const close = () => {
    if (current) paragraphs.push({ page: current.page, text: joinLines(current.lines) });
    current = null;
  };

  for (const { page, text } of contentLines(pages)) {
    if (text === "") {
      // A blank line ends a paragraph only if its last sentence is finished;
      // otherwise it is a page break in the middle of a sentence.
      if (current && endsSentence(joinLines(current.lines))) close();
      continue;
    }
    if (HEADING.test(text)) {
      close();
      continue;
    }
    const start = ENTRY_START.exec(text);
    if (start) {
      close();
      current = { page, lines: [text] };
      continue;
    }
    if (current) current.lines.push(text);
  }
  close();

  return paragraphs.filter((p) => /asbestos|\bACMs?\b/i.test(p.text));
}

const FIBER =
  /(\d+(?:\.\d+)?\s*%(?:\s*-\s*\d+(?:\.\d+)?\s*%)?)\s+(chrysotile|amosite|crocidolite|anthophyllite|tremolite\s*\/\s*actinolite|tremolite|actinolite)/gi;

function asbestosContent(text: string): string | null {
  const found: string[] = [];
  for (const m of text.matchAll(FIBER)) {
    const pct = m[1].replace(/\s*-\s*/, " - ").replace(/\s+%/g, "%");
    const type = m[2].replace(/\s*\/\s*/, " / ").toLowerCase();
    const item = `${pct} ${type}`;
    if (!found.includes(item)) found.push(item);
  }
  if (found.length > 0) return found.join("; ");
  if (/\bassumed\b/i.test(text)) return "Assumed";
  return null;
}

function category(text: string): MaterialCategory | null {
  const at = text.search(/classified\s+as/i);
  if (at < 0) return null;
  const after = text.slice(at, at + 80);
  if (/classified\s+as\s+(?:an?\s+)?friable\b/i.test(after)) return "friable";
  // OCR reads "II" as "Il", "IT", "11" and similar.
  if (/Category\s+(?:II|Il|lI|IT|ll|11|I1|1I|2)\b/i.test(after)) return "category_2";
  if (/Category\s+(?:I|l|1)\b/i.test(after)) return "category_1";
  return null;
}

function condition(text: string): string | null {
  const m = /\b(?:in|was in|were in|observed in)\s+((?:good|fair|poor|damaged)(?:\s+to\s+(?:good|fair|poor))?)\s+condition/i.exec(
    text,
  );
  return m ? m[1].toLowerCase() : null;
}

const AREA_OR_LENGTH =
  /(?:an\s+estimated(?:\s+total\s+of)?(?:\s+approximately)?|estimated\s+total\s+of(?:\s+approximately)?|approximately)\s+(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s+(?:[^\w\s]\s+)?(square\s+feet|linear\s+feet)\b(?!\s+per\b)(.*?)(?=,?\s+and\s+approximately|,\s*approximately|[.;](?:\s|$)|$)/gi;

const COUNT =
  /(?:estimated\s+total\s+of\s+approximately|approximately)\s+(\d{1,3}(?:,\d{3})*)\s+([a-z][a-z /-]{2,40}?)(?=[.,;]|\s+(?:on|in|at|throughout)\b|$)/gi;

function cleanLocation(text: string): string | null {
  const t = text
    .trim()
    .replace(/^,\s*/, "")
    .replace(/^(?:of|in|on|at|covering)\s+/i, "")
    .replace(/\s*[,.;]$/, "")
    .trim();
  return t.length > 0 ? t : null;
}

function workAreaFrom(location: string | null): string | null {
  if (!location) return null;
  const floors = [...location.matchAll(/\b(\d+(?:st|nd|rd|th))\s+floor\b/gi)];
  return floors.length === 1 ? `${floors[0][1].toLowerCase()} floor` : null;
}

function nameOf(paragraph: string): string {
  const m = ENTRY_START.exec(paragraph);
  return m ? m[1].trim().replace(/\s+/g, " ").replace(/\s*\/\s*/g, " / ") : paragraph.slice(0, 40);
}

/** Reads every material in the document; one row per quantity printed for it. */
export function findMaterials(pages: PageText[]): ExtractedRow[] {
  const rows: ExtractedRow[] = [];
  for (const p of findParagraphs(pages)) {
    const text = fixFloorOrdinals(p.text);
    const base = {
      material: nameOf(text),
      asbestosContent: asbestosContent(text),
      category: category(text),
      condition: condition(text),
      sourcePage: p.page,
    };
    const notes: string[] = [];
    if (!base.category) notes.push("Category not found in the document");

    const quantities = [...text.matchAll(AREA_OR_LENGTH)].map((m) => ({
      quantity: Number(m[1].replace(/,/g, "")),
      unit: (/square/i.test(m[2]) ? "SF" : "LF") as MaterialUnit,
      locations: cleanLocation(m[3]),
    }));
    if (quantities.length === 0) {
      for (const m of text.matchAll(COUNT)) {
        quantities.push({
          quantity: Number(m[1].replace(/,/g, "")),
          unit: "each",
          locations: cleanLocation(m[2]),
        });
      }
    }

    if (quantities.length === 0) {
      rows.push({
        ...base,
        locations: null,
        quantity: null,
        unit: null,
        workArea: null,
        notes: [...notes, "No quantity in the document"],
      });
      continue;
    }
    for (const q of quantities) {
      const rowNotes = [...notes];
      if (!q.locations) rowNotes.push("Location isn't stated next to this quantity; see the page");
      rows.push({ ...base, ...q, workArea: workAreaFrom(q.locations), notes: rowNotes });
    }
  }
  return rows;
}
