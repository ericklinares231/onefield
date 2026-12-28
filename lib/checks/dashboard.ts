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
};

/** A visit checked out recently, with its sampling shortfalls (`error`: it couldn't be checked). */
export type ShortfallVisit = {
  id: string;
  jobId: string;
  jobAddress: string;
  techName: string;
  checkedOutAt: string | null;
  lines: string[];
  error?: boolean;
};

export type DashJob = { id: string; address: string; flags: SetupFlag[] };

export type Attention = { key: string; text: string; href: string };

/**
 * A checked-out visit whose daily log has visit details but no reviewer sign-off yet.
 * problem: why its daily log can't be made yet (then there's nothing to sign), or null.
 */
export type ToSign = { id: string; jobId: string; jobAddress: string; techName: string; problem: string | null };

/**
 * A job's final report with a description written that isn't signed as it is now:
 * never signed, or changed since it was. problem: why it can't be signed yet, or null.
 */
export type FinalToSign = { jobId: string; jobAddress: string; changed: boolean; problem: string | null };

/** The link with "came from the Dashboard", so the page opened shows "← Dashboard". */
export function fromDashboard(href: string): string {
  const [path, hash] = href.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}from=dashboard${hash ? `#${hash}` : ""}`;
}

export function needsAttention(
  input: {
    visits: DashVisit[];
    shortfalls?: ShortfallVisit[];
    jobs: DashJob[];
    failedSaves: number | null;
    toSign?: ToSign[];
    finalToSign?: FinalToSign[];
    /** Cancelled jobs: nothing of theirs is listed (they take no new work). */
    cancelledJobIds?: ReadonlySet<string>;
  },
  firmId: string,
  now: Date,
): Attention[] {
  const job = (id: string) => `/firms/${firmId}/jobs/${id}`;
  const items: Attention[] = [];
  const live = <T extends { jobId: string }>(list: T[] | undefined): T[] => (list ?? []).filter((x) => !input.cancelledJobIds?.has(x.jobId));

  // 0. Daily logs waiting for a reviewer's signature (first: it's the office's own job).
  // Each item opens the exact place on the page (#sign, #daily-log, #details, #minimums, #setup).
  for (const v of live(input.toSign)) {
    items.push(
      v.problem
        ? {
            key: `sign-${v.id}`,
            text: `${v.techName}'s daily log at ${v.jobAddress} can't be made yet: ${v.problem}`,
            href: `${job(v.jobId)}/visits/${v.id}#daily-log`,
          }
        : {
            key: `sign-${v.id}`,
            text: `Sign the daily log: ${v.jobAddress} (${v.techName}'s visit).`,
            href: `${job(v.jobId)}/visits/${v.id}#sign`,
          },
    );
  }

  // 0b. Final reports waiting for a reviewer's signature (#sign), or why they can't be signed yet.
  for (const r of live(input.finalToSign)) {
    const report = `${job(r.jobId)}/report`;
    items.push(
      r.problem
        ? {
            key: `final-${r.jobId}`,
            text: r.changed
              ? `The signed final report for ${r.jobAddress} changed and can't be signed again yet: ${r.problem}.`
              : `The final report for ${r.jobAddress} can't be signed yet: ${r.problem}.`,
            href: report,
          }
        : r.changed
          ? { key: `final-${r.jobId}`, text: `Sign the final report again: ${r.jobAddress} (changed since it was signed).`, href: `${report}#sign` }
          : { key: `final-${r.jobId}`, text: `Sign the final report: ${r.jobAddress}.`, href: `${report}#sign` },
    );
  }

  // 1. Still checked in after a long time: probably forgot to check out.
  // Every job, cancelled too: an open visit is wrong hours whatever the job's status.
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
  for (const v of live(input.visits)) {
    if (!v.checkedOutAt || v.hasDetails) continue;
    items.push({
      key: `details-${v.id}`,
      text: `${v.techName} checked out at ${v.jobAddress} without visit details (needed for the daily report and hours).`,
      href: `${job(v.jobId)}/visits/${v.id}#details`,
    });
  }

  // 3. Checked out short of the sampling minimums (warned, never blocking).
  const shortfallSince = now.getTime() - SHORTFALL_DAYS * 86_400_000;
  for (const v of live(input.shortfalls)) {
    if (!v.checkedOutAt || Date.parse(v.checkedOutAt) < shortfallSince) continue;
    const href = `${job(v.jobId)}/visits/${v.id}#minimums`;
    if (v.error) {
      items.push({ key: `minimums-${v.id}`, text: `${v.techName}'s visit at ${v.jobAddress}: the sampling minimums couldn't be checked. Open the visit.`, href });
      continue;
    }
    if (v.lines.length === 0) continue;
    const more = v.lines.length > 1 ? ` (+${v.lines.length - 1} more)` : "";
    items.push({ key: `minimums-${v.id}`, text: `${v.techName}'s visit at ${v.jobAddress} is short of the sampling minimums: ${v.lines[0]}${more}`, href });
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
  for (const j of input.jobs.filter((j) => !input.cancelledJobIds?.has(j.id))) {
    const warnings = j.flags.filter((f) => f.level === "warning");
    if (warnings.length === 0) continue;
    const more = warnings.length > 1 ? ` (+${warnings.length - 1} more)` : "";
    items.push({ key: `setup-${j.id}`, text: `${j.address}: ${warnings[0].message}${more}`, href: `${job(j.id)}#setup` });
  }

  return items.map((item) => ({ ...item, href: fromDashboard(item.href) }));
}
