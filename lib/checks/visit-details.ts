// Visit details at the end of a visit (they fill the daily report header):
// address, on site from/to, lunch, mileage and expenses. Total hours are
// calculated, never typed. Nothing is left blank silently: lunch, mileage and
// expenses must be a number or a tapped "None"/"No lunch". The checks here are
// shared by the phone and the server.

import { totalHoursOnSite } from "@/lib/calc/hours";
import { clockToMinutes } from "@/lib/calc/time";
import { checkShortText } from "./short-text";

export type DetailsInput = {
  address: string;
  /** "HH:MM", 24-hour, the phone's own time. */
  from: string;
  to: string;
  /** Minutes, or null while nothing is tapped or typed. 0 = "No lunch" was tapped. */
  lunch: number | null;
  /** As typed, or "none" when None was tapped, or "" while untouched. */
  mileage: string;
  expenses: string;
};

export type CheckedDetails = {
  address: string;
  from: string;
  to: string;
  lunch: number;
  mileage: number;
  expenses: number;
  /** Calculated: (to − from − lunch). */
  workedMinutes: number;
};

export const MAX_MILEAGE = 2000;
export const MAX_EXPENSES = 10000;
export const MAX_ADDRESS = 200;

/** A typed amount: "42", "42.5", "1,250", "$45.20", or "none". Anything that could mean two things is refused. */
export function readAmount(
  typed: string,
  what: string,
  opts: { decimals: number; max: number; money?: boolean },
): { ok: true; value: number } | { ok: false; problem: string } {
  const t = typed.trim();
  if (t.toLowerCase() === "none") return { ok: true, value: 0 };
  if (!t) return { ok: false, problem: `Enter the ${what}, or tap None.` };
  const body = opts.money ? t.replace(/^\$\s*/, "") : t;
  const dec = opts.decimals > 0 ? `(\\.\\d{1,${opts.decimals}})?` : "";
  if (!new RegExp(`^(\\d+|\\d{1,3}(,\\d{3})+)${dec}$`).test(body)) {
    if (/[a-z]/i.test(body)) return { ok: false, problem: `Type only the number for the ${what}.` };
    if (body.startsWith("-")) return { ok: false, problem: `The ${what} can't be negative.` };
    return { ok: false, problem: `Type the ${what} as a plain number, like ${opts.money ? "45.20" : "42"}.` };
  }
  const value = Number(body.replace(/,/g, ""));
  if (value > opts.max) return { ok: false, problem: `That ${what} is over ${opts.max.toLocaleString("en-US")}. Check the number.` };
  return { ok: true, value };
}

export function checkDetails(d: DetailsInput): { ok: true; details: CheckedDetails } | { ok: false; problem: string } {
  const address = checkShortText(d.address, "the job address", MAX_ADDRESS);
  if (!address.ok) return address;
  let from: number;
  let to: number;
  try {
    from = clockToMinutes(d.from);
    to = clockToMinutes(d.to);
  } catch {
    return { ok: false, problem: "Enter the on-site times." };
  }
  if (to <= from) {
    return { ok: false, problem: "The \"to\" time must be after the \"from\" time. (Visits past midnight aren't supported yet: tell the office.)" };
  }
  if (d.lunch === null) return { ok: false, problem: "Tap the lunch time, or No lunch." };
  if (!Number.isInteger(d.lunch) || d.lunch < 0) return { ok: false, problem: "Lunch must be whole minutes." };
  if (d.lunch >= to - from) return { ok: false, problem: "Lunch can't be as long as the time on site." };
  const mileage = readAmount(d.mileage, "mileage", { decimals: 1, max: MAX_MILEAGE });
  if (!mileage.ok) return mileage;
  const expenses = readAmount(d.expenses, "expenses", { decimals: 2, max: MAX_EXPENSES, money: true });
  if (!expenses.ok) return expenses;
  // The one calculation, from the existing hours rule (it throws on anything odd).
  const hours = totalHoursOnSite(d.from, d.to, d.lunch);
  return {
    ok: true,
    details: {
      address: address.value,
      from: d.from,
      to: d.to,
      lunch: d.lunch,
      mileage: mileage.value,
      expenses: expenses.value,
      workedMinutes: Math.round(hours * 60),
    },
  };
}

/** "8.0 h (510 min on site − 30 min lunch = 480 min)" */
export function describeHours(from: string, to: string, lunch: number): string {
  const onSite = clockToMinutes(to) - clockToMinutes(from);
  const worked = onSite - lunch;
  return `${(worked / 60).toFixed(1)} h (${onSite} min on site − ${lunch} min lunch = ${worked} min)`;
}

/** A stored time shown as "HH:MM" in the phone's time zone (offset = minutes east of UTC). */
export function localClock(iso: string, utcOffsetMinutes: number): string {
  const d = new Date(Date.parse(iso) + utcOffsetMinutes * 60_000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** The phone-local date of a stored time, "YYYY-MM-DD". */
export function localDate(iso: string, utcOffsetMinutes: number): string {
  return new Date(Date.parse(iso) + utcOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

export type SavedDetails = CheckedDetails & { utcOffsetMinutes: number };

/** What the reviewer should notice: an address or a time different from the job and the taps. */
export function detailFlags(
  d: SavedDetails,
  visit: { checkedInAt: string; checkedOutAt: string | null },
  jobAddress: string,
): string[] {
  const flags: string[] = [];
  if (d.address.trim().toLowerCase() !== jobAddress.trim().toLowerCase()) {
    flags.push(`Address changed by the tech (job record: ${jobAddress}).`);
  }
  const tappedIn = localClock(visit.checkedInAt, d.utcOffsetMinutes);
  if (d.from !== tappedIn) flags.push(`"From" edited: check-in tap said ${tappedIn}.`);
  if (visit.checkedOutAt) {
    const tappedOut = localClock(visit.checkedOutAt, d.utcOffsetMinutes);
    if (d.to !== tappedOut) flags.push(`"To" edited: check-out tap said ${tappedOut}.`);
  }
  return flags;
}

/** A saved version back as screen input (0 mileage or expenses = the tapped "None"). */
export function toDetailsInput(d: Pick<CheckedDetails, "address" | "from" | "to" | "lunch" | "mileage" | "expenses">): DetailsInput {
  const amount = (n: number) => (n === 0 ? "none" : String(n));
  return { address: d.address, from: d.from, to: d.to, lunch: d.lunch, mileage: amount(d.mileage), expenses: amount(d.expenses) };
}

type Comparable = Pick<CheckedDetails, "address" | "from" | "to" | "lunch" | "mileage" | "expenses">;

/** What an edit changed, in words ("Mileage: 0 → 42"). */
export function detailChanges(before: Comparable, after: Comparable): string[] {
  const show = (k: keyof Comparable, v: string | number) =>
    k === "mileage" || k === "expenses" ? (v === 0 ? "None" : k === "expenses" ? `$${Number(v).toFixed(2)}` : String(v)) : k === "lunch" ? (v === 0 ? "No lunch" : `${v} min`) : String(v);
  const label: Record<keyof Comparable, string> = { address: "Address", from: "From", to: "To", lunch: "Lunch", mileage: "Mileage", expenses: "Expenses" };
  return (Object.keys(label) as (keyof Comparable)[])
    .filter((k) => before[k] !== after[k])
    .map((k) => `${label[k]}: ${show(k, before[k])} → ${show(k, after[k])}`);
}
