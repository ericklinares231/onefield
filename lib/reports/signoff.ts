// Signing a visit's Daily Log and Data Sheet (owner, 2026-12-12): reviewers and
// admins sign with a saved signature; signing freezes what was signed. A log is
// signed only when nothing is missing (no samples "Not counted yet", no results
// "Not worked out", no problems). Pure.

import type { DailyLog } from "./daily-log";
import type { DataSheet } from "./data-sheet";

export type SignedContent = { log: DailyLog; sheet: DataSheet };

/** Latin letters that don't split into a base letter and an accent. */
const PLAIN: Record<string, string> = { ł: "l", ø: "o", æ: "a", œ: "o", đ: "d", ð: "d", þ: "t", ß: "s", ı: "i" };

/**
 * "Pat Rivera" → "PR"; "Ana María de la Cruz" → "AMDL" (up to 4 letters);
 * "Łukasz Ødegaard" → "LO". Null when a word starts with a letter that has no
 * Latin form here (the signer is asked to fix their name), or with no letters.
 */
export function initialsOf(name: string): string | null {
  const out: string[] = [];
  for (const word of name.split(/[\s-]+/).filter(Boolean)) {
    const first = [...word].find((c) => /\p{L}/u.test(c));
    if (!first) continue;
    const lower = first.toLowerCase();
    const plain = PLAIN[lower] ?? lower.normalize("NFD").replace(/\p{M}/gu, "");
    if (!/^[a-z]$/.test(plain)) return null;
    out.push(plain.toUpperCase());
  }
  return out.length ? out.slice(0, 4).join("") : null;
}

/** What must be finished before the log can be signed (empty: it can be signed). */
export function signBlockers(content: SignedContent): string[] {
  const out = [...content.log.problems];
  for (const r of content.sheet.rows) {
    const [code, , , , , , , , fibers, result] = r;
    if (fibers === "Not counted yet" || result === "Not counted yet") out.push(`Sample ${code}: not counted yet.`);
    else if (result === "TEM: from the lab") out.push(`Sample ${code}: the TEM result from the lab isn't in yet.`);
    else if (result === "Not worked out") out.push(`Sample ${code}: the result isn't worked out (see COMMENTS on the data sheet).`);
  }
  return out;
}

export type SignStatus = { kind: "unsigned" } | { kind: "signed"; at: string; by: string } | { kind: "changed"; at: string; by: string };

/** Whether the newest sign-off still matches the log as it is now. */
export function signStatus(latest: { contentHash: string; signedAt: string; signerName: string } | null, currentHash: string | null): SignStatus {
  if (!latest) return { kind: "unsigned" };
  return latest.contentHash === currentHash ? { kind: "signed", at: latest.signedAt, by: latest.signerName } : { kind: "changed", at: latest.signedAt, by: latest.signerName };
}

/** "signed Dec 12, 2026 18:05", in the signer's own time zone at signing. */
export function signedText(iso: string, utcOffsetMinutes: number): string {
  const d = new Date(Date.parse(iso) + utcOffsetMinutes * 60_000);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return `signed ${date} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
