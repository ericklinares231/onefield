// Signing a visit's Daily Log and Data Sheet (owner, 2026-12-12): reviewers and
// admins sign with a saved signature; signing freezes what was signed. A log is
// signed only when nothing is missing (no samples "Not counted yet", no results
// "Not worked out", no problems). Pure.

import type { DailyLog } from "./daily-log";
import type { DataSheet } from "./data-sheet";

export type SignedContent = { log: DailyLog; sheet: DataSheet };

/** "Erick Linares" → "EL"; "Ana María de la Cruz" → "AMDL" (up to 4 letters); null without letters. */
export function initialsOf(name: string): string | null {
  const letters = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[\s-]+/)
    .map((w) => w.replace(/[^A-Za-z]/g, "")[0])
    .filter(Boolean)
    .map((c) => c.toUpperCase());
  return letters.length ? letters.slice(0, 4).join("") : null;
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

/** "signed Dec 12, 2026 18:05", in the visit's own time zone. */
export function signedText(iso: string, utcOffsetMinutes: number): string {
  const d = new Date(Date.parse(iso) + utcOffsetMinutes * 60_000);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return `signed ${date} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
