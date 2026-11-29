// Reads the asbestos-containing materials out of a survey laid out like the
// pilot firm's (Test job G): a summary table of confirmed ACMs (sample ID,
// material, PLM result), a full sample inventory (sample ID, area, location,
// material, component, result), and categories stated in the conclusions.
//
// Only copies what is printed. Surveys give no quantities, so every row says
// so. Trace (<1%) samples are listed and flagged, never counted as ACM and
// never dropped. When the summary and the inventory disagree, the reviewer is
// told; the rules never pick one.

import type { MaterialCategory } from "@/lib/checks/job-setup";
import type { ExtractedRow } from "./materials";
import { contentLines, joinLines, type PageLine, type PageText } from "./text";

const SAMPLE_ID = /^(\d{6}-\d{2,3})\b\s*(.*)$/;
const PERCENT = /(\d+(?:\.\d+)?\s*%\s*(?:-\s*\d+(?:\.\d+)?\s*%\s*)?)(chrysotile|amosite|crocidolite|anthophyllite|tremolite|actinolite)/i;
const TRACE = /trace\s*\(\s*<\s*1\s*%\s*\)\s*(chrysotile|amosite|crocidolite|anthophyllite|tremolite|actinolite)?/i;
const RESULT_AT_END = new RegExp(`(?:NAD|${TRACE.source}|${PERCENT.source})\\s*$`, "i");

/**
 * True when the document has both a numbered summary of confirmed ACMs and a
 * numbered sample inventory with sample IDs (a lab appendix alone isn't enough).
 */
export function isSurveyLayout(pages: PageText[]): boolean {
  const s = splitSections(pages);
  return blocks(s.summary).length > 0 && blocks(s.inventory).length >= 3;
}

type Section = "before" | "summary" | "inventory" | "after";

/** A numbered heading ("2.2 Complete Bulk ...", "Table 1. ..."), not a contents line ("... . . . 3"). */
const isHeading = (line: string) => /^(?:\d+(?:\.\d+)*|Table\s+\d+\.?)\s+[A-Z]/.test(line) && !/(?:\.\s*){3,}/.test(line);

function sectionOf(line: string, current: Section): Section {
  if (!isHeading(line)) return current;
  if (/conclusions?\b/i.test(line)) return "after";
  if (/sample\s+inventory/i.test(line)) return "inventory";
  if (/confirmed\s+asbestos|asbestos-containing\s+materials/i.test(line)) return "summary";
  return current;
}

type Block = { id: string; page: number; text: string };

/** "2% Chrysotile" → "2% chrysotile"; "Trace (<1%) Chrysotile" → "Trace (<1%) chrysotile". */
function tidyResult(r: string): string {
  return r.replace(/\s+/g, " ").replace(/\s*%/g, "%").trim().replace(/[A-Z][a-z]+$/, (w) => w.toLowerCase());
}

/** Splits a section into blocks, one per sample ID (wrapped cells joined). */
function blocks(lines: PageLine[]): Block[] {
  const out: Block[] = [];
  let current: { id: string; page: number; lines: string[] } | null = null;
  let lastPage = -1;
  for (const { page, text } of lines) {
    const firstOnPage = page !== lastPage && text !== "";
    if (text !== "") lastPage = page;
    // A bare page number is only skipped as the first line of a page ("see sample 46" keeps its 46).
    if (firstOnPage && /^\d{1,2}$/.test(text)) continue;
    if (/^sample\s+id\b/i.test(text)) continue; // a table's header row
    // A heading like "AUXILIARY BUILDING" only between rows (the last row has its result);
    // inside a row, an all-caps line such as "MEZZANINE" is a cell and is kept.
    const rowDone = !current || RESULT_AT_END.test(joinLines(current.lines));
    if (rowDone && /^[A-Z][A-Z ]{3,}$/.test(text) && !SAMPLE_ID.test(text)) continue;
    const m = SAMPLE_ID.exec(text);
    if (m) {
      if (current) out.push({ id: current.id, page: current.page, text: joinLines(current.lines) });
      current = { id: m[1], page, lines: m[2] ? [m[2]] : [] };
    } else if (current && text) {
      current.lines.push(text);
    }
  }
  if (current) out.push({ id: current.id, page: current.page, text: joinLines(current.lines) });
  return out;
}

/** The categories the conclusions give, as [material words, category] pairs. */
function categoriesFromConclusions(lines: PageLine[]): [string, MaterialCategory][] {
  const text = joinLines(lines.map((l) => l.text));
  const pairs: [string, MaterialCategory][] = [];
  for (const m of text.matchAll(/([^.]*?)\s+(?:is|are)\s+classified\s+as\s+(Category\s+II|Category\s+I|friable)\b/gi)) {
    const cat: MaterialCategory = /friable/i.test(m[2]) ? "friable" : /II/.test(m[2]) ? "category_2" : "category_1";
    const names = m[1]
      .replace(/^.*?\b(?:the\s+)?asbestos-containing\s+/i, "")
      .split(/,\s*(?:and\s+)?|\s+and\s+/i)
      .map((n) => n.trim().toLowerCase().replace(/^resilient\s+/, ""))
      .filter((n) => n.length >= 3);
    for (const n of names) pairs.push([n, cat]);
  }
  return pairs;
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, " ").trim();

function categoryFor(material: string, pairs: [string, MaterialCategory][]): MaterialCategory | null {
  const m = key(material);
  const hit = pairs.find(([n]) => m.includes(key(n)) || key(n).includes(m));
  return hit ? hit[1] : null;
}

/** The area cell at the start of an inventory description ("Main Building", "MEZZANINE"). */
function areaOf(description: string): { area: string | null; rest: string } {
  const m = /^((?:[\w-]+\s+){0,2}Building|MEZZANINE|Mezzanine)\b\s*(.*)$/.exec(description);
  if (!m) return { area: null, rest: description };
  const area = m[1] === "MEZZANINE" ? "Mezzanine" : m[1];
  return { area, rest: m[2] };
}

function splitSections(pages: PageText[]): Record<Section, PageLine[]> {
  const bySection: Record<Section, PageLine[]> = { before: [], summary: [], inventory: [], after: [] };
  let section: Section = "before";
  for (const line of contentLines(pages)) {
    section = sectionOf(line.text, section);
    bySection[section].push(line);
  }
  return bySection;
}

/** Reads a survey's confirmed ACMs (one row per sample) plus its trace samples. */
export function findSurveyMaterials(pages: PageText[]): ExtractedRow[] {
  const bySection = splitSections(pages);
  const inventory = new Map(blocks(bySection.inventory).map((b) => [b.id, b]));
  const categories = categoriesFromConclusions(bySection.after);
  const rows: ExtractedRow[] = [];
  const inSummary = new Set<string>();

  const row = (b: Block, fields: Partial<ExtractedRow> & { material: string }, notes: string[]): ExtractedRow => {
    const category = fields.category ?? null;
    return {
      asbestosContent: null,
      condition: null,
      locations: null,
      quantity: null,
      unit: null,
      workArea: null,
      sourcePage: b.page,
      sampleId: b.id,
      ...fields,
      category,
      notes: [`Sample ${b.id}`, ...notes, ...(category ? [] : ["Category not found in the document"]), "No quantity in the document"],
    };
  };

  // 1. Every row of the summary table, never skipped.
  for (const s of blocks(bySection.summary)) {
    inSummary.add(s.id);
    const percent = PERCENT.exec(s.text);
    const material = (percent ? s.text.slice(0, percent.index) : s.text).trim() || `Sample ${s.id}`;
    const notes: string[] = [];
    if (!percent) notes.push(`Couldn't read the PLM result for this sample ("${s.text}"); see the page.`);
    const result = percent ? tidyResult(percent[0]) : null;
    const inv = inventory.get(s.id);
    let where: { area: string | null; rest: string } = { area: null, rest: "" };
    if (!inv) {
      notes.push("Not found in the sample inventory; see the page.");
    } else {
      const invResult = RESULT_AT_END.exec(inv.text);
      where = areaOf((invResult ? inv.text.slice(0, invResult.index) : inv.text).trim());
      // Same material when every word of the summary's name is in the inventory line
      // ("Black Mastic" = "Black residual mastic"); "Joint Compound" vs "Drywall" is not.
      // The inventory's cells (location, material, component) can't be told apart in
      // the text, so a summary word in the location also counts.
      const restWords = new Set(key(where.rest).split(" "));
      if (!key(material).split(" ").every((w) => restWords.has(w))) {
        notes.push(`The summary table says "${material}"; the sample inventory says "${where.rest}". Check the page.`);
      }
      if (!invResult) notes.push("The sample inventory's result for this sample couldn't be read; see the page.");
      else if (result && tidyResult(invResult[0]) !== result) {
        notes.push(`The summary table says ${result}; the sample inventory says ${tidyResult(invResult[0])}. Check the page.`);
      }
    }
    rows.push(
      row(inv ?? s, { material, asbestosContent: result, category: categoryFor(material, categories), locations: where.rest || null, workArea: where.area }, notes),
    );
  }

  // 2. The inventory: positives missing from the summary, and trace samples.
  for (const b of inventory.values()) {
    if (inSummary.has(b.id)) continue;
    const result = RESULT_AT_END.exec(b.text);
    if (!result || /^NAD/i.test(result[0])) continue;
    const where = areaOf(b.text.slice(0, result.index).trim());
    const printed = `Printed in the inventory as "${where.rest}"; name the material before keeping this row.`;
    if (TRACE.test(result[0])) {
      rows.push(
        row(b, { material: `Trace sample ${b.id}`, asbestosContent: tidyResult(result[0]), locations: where.rest || null, workArea: where.area }, [
          "Trace (<1%): below the 1% limit, so not counted as asbestos-containing by PLM. The lab recommends TEM; the reviewer decides.",
          printed,
        ]),
      );
    } else {
      rows.push(
        row(b, { material: `Sample ${b.id}`, asbestosContent: tidyResult(result[0]), locations: where.rest || null, workArea: where.area }, [
          "Positive in the sample inventory but not in the summary table. Check the page.",
          printed,
        ]),
      );
    }
  }
  return rows;
}
