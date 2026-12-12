// What the firm dashboard lists under "Needs attention", most urgent first.
// Each item says what's wrong in plain words and links to where to fix it.
import type { SetupFlag } from "./job-setup";

/** A visit still open this long is probably a forgotten check-out. */
export const OPEN_TOO_LONG_HOURS = 14;

/** Sampling shortfalls stay listed this long after check-out (until reviewer sign-off exists). */
export const SHORTFALL_DAYS = 7;

export type DashVisit = {
  id: string;
  jobId: string;
  jobAddress: string;
  techName: string;
  checkedInAt: string;
  checkedOutAt: string | null;
  hasDetails: boolean;
  /** Sampling minimums not met (from `shortfalls`); empty or missing when none or not loaded. */
  shortfalls?: string[];
};

export type DashJob = { id: string; address: string; flags: SetupFlag[] };

export type Attention = { key: string; text: string; href: string };

export function needsAttention(
  input: { visits: DashVisit[]; jobs: DashJob[]; failedSaves: number | null },
  firmId: string,
  now: Date,
): Attention[] {
  const job = (id: string) => `/firms/${firmId}/jobs/${id}`;
  const items: Attention[] = [];

  // 1. Still checked in after a long time: probably forgot to check out.
  for (const v of input.visits) {
    if (v.checkedOutAt) continue;
    const hours = (now.getTime() - new Date(v.checkedInAt).getTime()) / 3_600_000;
    if (hours >= OPEN_TOO_LONG_HOURS) {
      items.push({
        key: `open-${v.id}`,
        text: `${v.techName} has been checked in at ${v.jobAddress} for ${Math.floor(hours)} hours. Forgot to check out?`,
        href: job(v.jobId),
      });
    }
  }

  // 2. Checked out without visit details: the daily report header can't be filled in.
  for (const v of input.visits) {
    if (!v.checkedOutAt || v.hasDetails) continue;
    items.push({
      key: `details-${v.id}`,
      text: `${v.techName} checked out at ${v.jobAddress} without visit details (needed for the daily report and hours).`,
      href: `${job(v.jobId)}/visits/${v.id}`,
    });
  }

  // 3. Checked out short of the sampling minimums (warned, never blocking).
  const shortfallSince = now.getTime() - SHORTFALL_DAYS * 86_400_000;
  for (const v of input.visits) {
    if (!v.checkedOutAt || Date.parse(v.checkedOutAt) < shortfallSince || !v.shortfalls?.length) continue;
    const more = v.shortfalls.length > 1 ? ` (+${v.shortfalls.length - 1} more)` : "";
    items.push({
      key: `minimums-${v.id}`,
      text: `${v.techName}'s visit at ${v.jobAddress} is short of the sampling minimums: ${v.shortfalls[0]}${more}`,
      href: `${job(v.jobId)}/visits/${v.id}`,
    });
  }

  // 4. Failed field saves (admins only; null = not shown to this person).
  if (input.failedSaves) {
    items.push({
      key: "saves",
      text: `${input.failedSaves} field ${input.failedSaves === 1 ? "save" : "saves"} failed in the last 7 days.`,
      href: `/firms/${firmId}/saves`,
    });
  }

  // 5. Job setup checks (warnings only), one line per job.
  for (const j of input.jobs) {
    const warnings = j.flags.filter((f) => f.level === "warning");
    if (warnings.length === 0) continue;
    const more = warnings.length > 1 ? ` (+${warnings.length - 1} more)` : "";
    items.push({ key: `setup-${j.id}`, text: `${j.address}: ${warnings[0].message}${more}`, href: job(j.id) });
  }

  return items;
}
