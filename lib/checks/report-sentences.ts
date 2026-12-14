// The check on every sentence of a final report's description (owner, 2026-12-13).
// Claude writes each sentence with the ids of the records it came from; a
// sentence passes only when every id is a real record and every number in it
// is in those records. A sentence a person wrote or changed has no ids: its
// numbers must be somewhere in the job's records (nobody types a number the
// records don't have; they add a note to the visit first). Spelled-out numbers
// ("three") and clock times ("15:05") count as the numbers they are. Pure.

export type Sentence = {
  text: string;
  /** The record ids Claude named; null when a person wrote or changed the sentence. */
  sources: string[] | null;
};

const WORDS: Record<string, string> = {
  zero: "0", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18",
  nineteen: "19", twenty: "20", thirty: "30", forty: "40", fifty: "50",
};
const WORD_RE = new RegExp(`\\b(${Object.keys(WORDS).join("|")})\\b`, "gi");

/**
 * The numbers in a text, as written: "1,200" → "1200", "15:05" → "1505", "three" → "3",
 * "-0.012" keeps its sign, "102926-02" is "102926" and "02".
 */
export function numbersIn(text: string): string[] {
  const t = text
    // "one" is a count only before a noun ("one negative air machine"), not in "no one", "one of", "one-hour".
    .replace(/(?<!\b(?:no|any|some|every|each|which|the|this|that)\s)\bone\b(?!\s+of\b|-|\s+another\b)(?=\s+[a-z])/gi, "1")
    .replace(WORD_RE, (w) => WORDS[w.toLowerCase()])
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h: string, m: string) => `${h.padStart(2, "0")}${m}`);
  const out: string[] = [];
  for (const m of t.matchAll(/(^|[^\p{L}\p{N}])?(-?)(\d+(?:[.,]\d+)*)/gu)) {
    const before = m[1] ?? "";
    // A minus right after a letter or digit is a hyphen ("102926-02"), not a sign.
    const sign = m[2] && (before === "" || /[^\p{L}\p{N}]/u.test(before)) ? "-" : "";
    out.push(sign + m[3].replace(/,(?=\d{3}\b)/g, ""));
  }
  return out;
}

/** What's wrong with a sentence (empty: it passes). `records` maps each id to its full text. */
export function checkSentence(s: Sentence, records: ReadonlyMap<string, string>): string[] {
  const problems: string[] = [];
  if (!s.text.trim()) return problems;
  const allNumbers = () => new Set([...records.values()].flatMap(numbersIn));
  if (s.sources === null) {
    const all = allNumbers();
    const extra = [...new Set(numbersIn(s.text).filter((n) => !all.has(n)))];
    if (extra.length) problems.push(`${list(extra)} ${extra.length === 1 ? "isn't" : "aren't"} in any record of this job. Add a note to the visit first, or remove ${extra.length === 1 ? "it" : "them"}.`);
    return problems;
  }
  if (s.sources.length === 0) problems.push("This sentence doesn't name the record it came from.");
  const unknown = s.sources.filter((id) => !records.has(id));
  if (unknown.length) problems.push(`It names a record that doesn't exist (${unknown.join(", ")}).`);
  const cited = new Set(s.sources.flatMap((id) => numbersIn(records.get(id) ?? "")));
  const extra = [...new Set(numbersIn(s.text).filter((n) => !cited.has(n)))];
  if (extra.length) problems.push(`${list(extra)} ${extra.length === 1 ? "isn't" : "aren't"} in the records this sentence came from.`);
  return problems;
}

const list = (nums: string[]) => (nums.length === 1 ? `The number ${nums[0]}` : `The numbers ${nums.join(", ")}`);

/** A section's text split into sentences (a person's edit), keeping Claude's sources for sentences left unchanged. */
export function editedSentences(text: string, before: readonly Sentence[]): Sentence[] {
  const kept = new Map(before.filter((s) => s.sources !== null).map((s) => [norm(s.text), s.sources]));
  return splitSentences(text).map((t) => ({ text: t, sources: kept.get(norm(t)) ?? null }));
}

const norm = (t: string) => t.replace(/\s+/g, " ").trim();

/** Sentences end at . ! or ? followed by a space and a capital letter, digit, quote or bracket. */
export function splitSentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((para) => norm(para).split(/(?<=[.!?]["”)]?)\s+(?=["“(]?[A-Z0-9])/))
    .map(norm)
    .filter(Boolean);
}
