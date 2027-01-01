// Today's scope against the job's material list: what's on the list for this
// work area, what isn't (flagged, needs a scope change record), and what the
// list says at the place the tech typed. Plain code that compares words and
// room numbers; it never guesses a material.

import type { Material } from "@/lib/db/materials";

export type ListRow = Pick<
  Material,
  "id" | "workArea" | "material" | "locations" | "quantity" | "unit" | "source" | "sourceDetail" | "confirmed"
>;

/** One thing being removed today: a list row, or what the tech typed. */
export type ScopePick =
  | { materialId: string; typedMaterial: null; typedLocation: null }
  | { materialId: null; typedMaterial: string; typedLocation: string };

export type ScopeChangeInfo = { approvedBy: string; basis: "tested" | "assumed" };

export type ScopeStatus =
  | { kind: "on-list"; row: ListRow }
  | { kind: "other-area"; row: ListRow; listedIn: string }
  | { kind: "no-area"; row: ListRow }
  | { kind: "not-on-list"; records: ListRecords }
  | { kind: "missing" };

export type ListRecords = { atLocation: ListRow[]; sameMaterialElsewhere: ListRow[] };

/** Work areas match ignoring case and surrounding spaces, as the database does. */
export const sameArea = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Does the job have a material list to pick from? Yes if any row came from a
 * document or the office, or the reviewer has confirmed any row. Otherwise
 * (a job that came with only an address) the tech enters the scope on site.
 */
export function jobHasList(rows: ListRow[]): boolean {
  return rows.some((r) => r.source !== "tech_entered" || r.confirmed);
}

/** The list split for picking: this work area first, the rest behind "More". */
export function splitByArea(rows: ListRow[], workArea: string) {
  return {
    here: rows.filter((r) => r.workArea !== null && sameArea(r.workArea, workArea)),
    elsewhere: rows.filter((r) => r.workArea !== null && !sameArea(r.workArea, workArea)),
    noArea: rows.filter((r) => r.workArea === null),
  };
}

export function scopeStatus(pick: ScopePick, rows: ListRow[], workArea: string): ScopeStatus {
  if (pick.materialId === null) {
    return { kind: "not-on-list", records: whatTheListSays(pick.typedMaterial, pick.typedLocation, rows, workArea) };
  }
  const row = rows.find((r) => r.id === pick.materialId);
  if (!row) return { kind: "missing" };
  if (row.workArea === null) return { kind: "no-area", row };
  if (!sameArea(row.workArea, workArea)) return { kind: "other-area", row, listedIn: row.workArea };
  return { kind: "on-list", row };
}

/** A material removed that isn't on this work area's list needs a scope change record. */
export function needsScopeChange(status: ScopeStatus): boolean {
  return status.kind === "not-on-list" || status.kind === "other-area";
}

export type ScopeFlag = { level: "review" | "info" | "waiting"; text: string };

const CHANGE_NEEDED = "Needs a scope change record: who approved it, and whether it was tested or assumed.";

/** The flag to show for one item, or null when it's plainly on the list and confirmed. */
export function scopeFlag(status: ScopeStatus, workArea: string, change: ScopeChangeInfo | null, notSent = false): ScopeFlag | null {
  if (change && needsScopeChange(status)) {
    if (notSent) return { level: "waiting", text: `Scope change on this phone, not sent yet: approved by ${change.approvedBy}, ${change.basis}.` };
    return { level: "info", text: `Scope change recorded: approved by ${change.approvedBy}, ${change.basis}.` };
  }
  switch (status.kind) {
    case "not-on-list":
      return { level: "review", text: `Not on the material list. ${CHANGE_NEEDED}` };
    case "other-area":
      return { level: "review", text: `Not on the ${workArea} list (listed for ${status.listedIn}). ${CHANGE_NEEDED}` };
    case "no-area":
      return { level: "review", text: "This list row has no work area yet. The reviewer sets it." };
    case "missing":
      return { level: "review", text: "This row is no longer on the material list." };
    case "on-list":
      if (status.row.confirmed) return null;
      if (status.row.source === "tech_entered") {
        const from = status.row.sourceDetail ? ` (${status.row.sourceDetail})` : "";
        return { level: "info", text: `Entered by tech${from}. The reviewer confirms it before reports are signed.` };
      }
      return { level: "info", text: "Not confirmed by the reviewer yet." };
  }
}

// --- What the list says at a typed place ----------------------------------

const STOP_WORDS = new Set([
  "and", "with", "the", "under", "below", "above", "behind", "from", "into", "room", "rooms", "suite", "suites",
  "area", "areas", "floor", "floors", "level", "throughout", "near", "side", "wall", "walls",
]);

const words = (s: string): string[] =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w))
    .filter(Boolean);

/** Room and suite numbers ("Suites 210/260" → 210, 260). */
const numbers = (s: string): string[] => s.match(/\b\d{2,}\b/g) ?? [];

function sharesPlace(typedLocation: string, row: ListRow): boolean {
  const place = `${row.locations ?? ""} ${row.workArea ?? ""}`;
  const typedNumbers = numbers(typedLocation);
  if (typedNumbers.length > 0) {
    const rowNumbers = new Set(numbers(place));
    return typedNumbers.some((n) => rowNumbers.has(n));
  }
  const rowWords = new Set(words(place));
  return words(typedLocation).some((w) => w.length >= 4 && !STOP_WORDS.has(w) && rowWords.has(w));
}

function sharesMaterial(typedMaterial: string, row: ListRow): boolean {
  const typed = [...new Set(words(typedMaterial).filter((w) => w.length >= 3 && !STOP_WORDS.has(w)))];
  if (typed.length === 0) return false;
  const rowWords = new Set(words(row.material));
  const shared = typed.filter((w) => rowWords.has(w)).length;
  return shared >= Math.min(2, typed.length);
}

/**
 * For a typed material: the list rows at the same place in this work area
 * (same room or suite number, or the same place words; rows with no work area
 * yet count too), and rows of a similar material anywhere else.
 */
export function whatTheListSays(typedMaterial: string, typedLocation: string, rows: ListRow[], workArea: string): ListRecords {
  const atLocation = rows.filter(
    (r) => (r.workArea === null || sameArea(r.workArea, workArea)) && sharesPlace(typedLocation, r),
  );
  const sameMaterialElsewhere = rows.filter((r) => !atLocation.includes(r) && sharesMaterial(typedMaterial, r));
  return { atLocation, sameMaterialElsewhere };
}

/** "Floor Mastic - Black, below carpet in Suite 210 (820 SF)" */
export function describeRow(row: ListRow): string {
  const where = row.locations ? `, ${row.locations}` : "";
  const qty = row.quantity !== null && row.unit !== null ? ` (${row.quantity.toLocaleString("en-US")} ${row.unit})` : "";
  const area = row.workArea ? ` · ${row.workArea}` : "";
  return `${row.material}${where}${qty}${area}`;
}

// --- Starting from the last scope for this work area ----------------------

export type EarlierItem = {
  materialId: string | null;
  typedMaterial: string | null;
  typedLocation: string | null;
  /** The list row its scope change added, if it had one. */
  addedMaterialId: string | null;
};

/**
 * What a new day's scope starts with: the list rows picked last time (a typed
 * item that got a scope change is now on the list as the row it added).
 * Typed items that never got a scope change are not carried over: they stay
 * flagged on the day they were recorded.
 */
export function carriedMaterialIds(earlier: EarlierItem[], rows: ListRow[]): string[] {
  const ids = earlier.flatMap((e) => (e.materialId ? [e.materialId] : e.addedMaterialId ? [e.addedMaterialId] : []));
  return [...new Set(ids)].filter((id) => rows.some((r) => r.id === id));
}
