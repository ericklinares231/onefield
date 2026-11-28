// Quick job: reads one line the office types ("Remove stucco on exterior wall,
// 100 Test Street, Laurel MD 20707 for Test Client") into a job draft: address,
// state, client, job type, and one row per material with where it is, its work
// area and any quantity typed with a unit. Plain code, no AI. Only what is
// typed is used: anything not recognised is null, so the screen shows "!" and
// a person fills it in. The office checks the draft before anything is saved.

import type { JobType } from "@/lib/checks/job-setup";
import { readQuantity, type Unit } from "@/lib/checks/quantity";
import { ASBESTOS_WORDS, CLEARANCE_WORDS, EITHER_TYPE, MATERIALS, MOLD_WORDS, workAreaIn } from "./one-line-words";
import { stateCode } from "./us-states";

export const MAX_LINE = 500;

export type QuickRow = {
  material: string;
  /** Where it is, as typed ("exterior wall"), or null. */
  location: string | null;
  workArea: string | null;
  quantity: number | null;
  unit: Unit | null;
  /** Things the office should look at ("820,5 SF wasn't read: ..."). */
  notes: string[];
};

export type QuickJob = {
  line: string;
  jobType: JobType | null;
  address: string | null;
  state: string | null;
  clientName: string | null;
  rows: QuickRow[];
};

const SUFFIX =
  "(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Boulevard|Blvd|Lane|Ln|Court|Ct|Place|Pl|Way|Pike|Square|Sq|Terrace|Ter|Parkway|Pkwy|Highway|Hwy|Circle|Cir|Trail|Trl)";
const STREET = new RegExp(
  `\\b\\d{1,6}\\s+(?:[A-Za-z0-9][A-Za-z0-9.'-]*\\s+){1,5}?${SUFFIX}\\b\\.?(?:\\s*,?\\s*(?:Unit|Apt\\.?|Suite|Ste\\.?|#)\\s*[A-Za-z0-9-]+)?`,
  "i",
);
// After the street: ", Laurel MD 20707", " MD", ", laurel, md", " Virginia 20170" ...
const CITY_STATE = /^\s*,?\s*((?:[A-Za-z.'-]+\s+){0,2}[A-Za-z.'-]+)\s*(,?)\s+([A-Za-z]{2})\.?(?:\s+(\d{5})(?:-\d{4})?)?(?=$|[\s,;.])/;
const STATE_ONLY = /^\s*(,?)\s*([A-Za-z]{2})\.?(?:\s+(\d{5})(?:-\d{4})?)?(?=$|[\s,;.])/;
const STATE_NAMES =
  "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming";
const CITY_STATE_NAME = new RegExp(
  `^\\s*,?\\s*(?:((?:[A-Za-z.'-]+\\s+){0,2}[A-Za-z.'-]+)\\s*,?\\s+)??(${STATE_NAMES})(?:\\s+(\\d{5})(?:-\\d{4})?)?(?=$|[\\s,;.])`,
  "i",
);

/**
 * A two-letter state is taken only when it can't be an ordinary word: typed in
 * capitals, after a comma, or followed by a ZIP code ("ok" alone is not Oklahoma).
 */
function twoLetterState(token: string, afterComma: boolean, zip: string | undefined): string | null {
  const code = stateCode(token);
  if (!code) return null;
  return token === token.toUpperCase() || afterComma || zip ? code : null;
}

type Span = { start: number; end: number };

function findAddress(line: string): { address: string | null; state: string | null; span: Span | null } {
  const street = STREET.exec(line);
  if (!street) return { address: null, state: null, span: null };
  const streetText = street[0].replace(/\s*,\s*/g, ", ").trim();
  const start = street.index;
  const afterStart = start + street[0].length;
  const rest = line.slice(afterStart);

  const named = CITY_STATE_NAME.exec(rest);
  if (named) {
    const code = stateCode(named[2]);
    if (code) {
      const city = named[1] ? `, ${named[1].trim()}` : "";
      return {
        address: `${streetText}${city}, ${code}${named[3] ? ` ${named[3]}` : ""}`,
        state: code,
        span: { start, end: afterStart + named[0].length },
      };
    }
  }
  const withCity = CITY_STATE.exec(rest);
  if (withCity) {
    const code = twoLetterState(withCity[3], withCity[2] === ",", withCity[4]);
    if (code) {
      return {
        address: `${streetText}, ${withCity[1].trim()}, ${code}${withCity[4] ? ` ${withCity[4]}` : ""}`,
        state: code,
        span: { start, end: afterStart + withCity[0].length },
      };
    }
  }
  const only = STATE_ONLY.exec(rest);
  if (only) {
    const code = twoLetterState(only[2], only[1] === ",", only[3]);
    if (code) {
      return {
        address: `${streetText}, ${code}${only[3] ? ` ${only[3]}` : ""}`,
        state: code,
        span: { start, end: afterStart + only[0].length },
      };
    }
  }
  return { address: streetText, state: null, span: { start, end: afterStart } };
}

/** "for Test Client" or "client: Test Client" at the end of the line (or of the part before the address). */
function findClient(text: string): { client: string | null; span: Span | null } {
  const m = /(?:^|[,;]\s*|\s)(?:client\s*:?|for)\s+([A-Z0-9][^,;]{0,80}?)\s*[.,;]?\s*$/.exec(text);
  if (!m) return { client: null, span: null };
  return { client: m[1].trim(), span: { start: m.index, end: text.length } };
}

const blank = (s: string, span: Span | null) =>
  span ? s.slice(0, span.start) + " ".repeat(span.end - span.start) + s.slice(span.end) : s;

const UNIT_WORDS: { unit: Unit; pattern: string }[] = [
  { unit: "SF", pattern: "sf|sq\\.?\\s*ft\\.?|square\\s+feet|square\\s+foot" },
  { unit: "LF", pattern: "lf|lin\\.?\\s*ft\\.?|linear\\s+feet|linear\\s+foot" },
  { unit: "each", pattern: "ea\\.?|each|pcs?|pieces?" },
];
const QUANTITY = new RegExp(
  `(?:^|[^\\w.,])([0-9][0-9.,]*)\\s*(${UNIT_WORDS.map((u) => u.pattern).join("|")})(?=\\W|$)`,
  "i",
);

function unitOf(word: string): Unit {
  for (const u of UNIT_WORDS) if (new RegExp(`^(?:${u.pattern})$`, "i").test(word.trim())) return u.unit;
  throw new Error(`unknown unit word ${word}`);
}

const PART_END = /;|,(?=\s*\D)|\band\b(?=\s+\d)/;
const PART_START = /;|,(?=\s*\D)|\band\b/;

const PREPOSITION = /\b(?:on|at|in|from|around|under|below|beneath|behind|above|along|throughout|inside|near)\b\s+(?:the\s+)?/i;

function cleanPlace(text: string): string | null {
  const t = text
    .replace(QUANTITY, " ")
    .replace(/\b(?:and|&|then|also|plus|remove|removal|abate|abatement|of)\s*$/i, "")
    .replace(/^[\s,;:.-]+|[\s,;:.-]+$/g, "")
    .replace(/\s+/g, " ");
  return t.length >= 2 ? t : null;
}

/** Where a material is: the words after "on / at / in ..." in its own part of the line. */
function placeIn(after: string, before: string): string | null {
  const a = PREPOSITION.exec(after);
  if (a) return cleanPlace(after.slice(a.index + a[0].length));
  const b = PREPOSITION.exec(before);
  return b ? cleanPlace(before.slice(b.index + b[0].length)) : null;
}

function quantityIn(text: string, notes: string[]): { quantity: number | null; unit: Unit | null } {
  const m = QUANTITY.exec(text);
  if (!m) return { quantity: null, unit: null };
  const read = readQuantity(m[1], unitOf(m[2]));
  if (read.ok) return { quantity: read.quantity, unit: read.unit };
  notes.push(`"${m[1]} ${m[2]}" wasn't read as a quantity: ${read.problem}`);
  return { quantity: null, unit: null };
}

export function readOneLine(input: string): QuickJob {
  const line = input.replace(/\s+/g, " ").trim().slice(0, MAX_LINE);
  const found = findAddress(line);
  let rest = blank(line, found.span);
  // The client is looked for after the address, or at the end of the line.
  const client = findClient(found.span ? rest.slice(found.span.end) : rest);
  if (client.span && found.span) {
    client.span = { start: client.span.start + found.span.end, end: client.span.end + found.span.end };
  }
  rest = blank(rest, client.span);

  // Materials, in the order typed, never overlapping (longest phrase wins).
  const hits: { name: string; start: number; end: number }[] = [];
  for (const m of MATERIALS) {
    const re = new RegExp(m.pattern.source, "gi");
    for (let x = re.exec(rest); x; x = re.exec(rest)) {
      const start = x.index;
      const end = start + x[0].length;
      if (!hits.some((h) => start < h.end && end > h.start)) hits.push({ name: m.name, start, end });
    }
  }
  hits.sort((a, b) => a.start - b.start);

  // A work area typed before the first material ("4th floor: ...") covers rows that don't name their own.
  const leading = hits.length > 0 ? workAreaIn(rest.slice(0, hits[0].start)) : null;

  const rows: QuickRow[] = hits.map((h, i) => {
    const notes: string[] = [];
    // Its own part of the line: up to a ";", a comma that isn't inside a number
    // ("1,360"), or an "and" that starts the next item's quantity.
    const after = rest.slice(h.end, i + 1 < hits.length ? hits[i + 1].start : rest.length).split(PART_END)[0];
    const prevEnd = i > 0 ? hits[i - 1].end : 0;
    const before = rest.slice(prevEnd, h.start).split(PART_START).pop() ?? "";
    const location = placeIn(after, before);
    let qty = quantityIn(after, notes);
    if (qty.quantity === null && notes.length === 0) qty = quantityIn(before, notes);
    const workArea = workAreaIn(`${before} ${after}`) ?? leading;
    return { material: h.name, location, workArea, quantity: qty.quantity, unit: qty.unit, notes };
  });

  const mold = MOLD_WORDS.test(line);
  const asbestos = ASBESTOS_WORDS.test(line) || hits.some((h) => !EITHER_TYPE.has(h.name));
  const jobType = typeFrom(mold, asbestos, CLEARANCE_WORDS.test(line), found.state);

  return { line, jobType, address: found.address, state: found.state, clientName: client.client, rows };
}

// Asbestos clearance picks the VA or MD type from the state typed in the line;
// with no state (or another state) the type is left for the office to choose.
function typeFrom(mold: boolean, asbestos: boolean, clearance: boolean, state: string | null): JobType | null {
  if (mold && !asbestos) return "mold_assessment";
  if (!asbestos || mold) return null;
  if (!clearance) return "asbestos_monitoring";
  if (state === "VA") return "asbestos_clearance_va";
  if (state === "MD") return "asbestos_clearance_md";
  return null;
}
