// "Where you are" in the desktop top bar, worked out from the page address:
// Jobs › 100 Example Way › Dec 27 visit › Visit details (Dashboard › … when opened
// from the Dashboard). Each part but the last is a
// link. Names come from the sidebar's data (job addresses, visit dates); a part with
// no known name is left out rather than shown as an id.

export type Crumb = { label: string; href: string | null };

const PAGES: Record<string, string> = {
  team: "Team",
  minimums: "Sampling minimums",
  "report-wording": "Report wording",
  "worker-data": "Worker data",
  saves: "Field saves",
  documents: "Document",
};

const JOB_PARTS: Record<string, string> = {
  visit: "Today's visit",
  report: "Final report",
};

const VISIT_PARTS: Record<string, string> = {
  details: "Visit details",
  "daily-log": "Daily log",
};

/** fromDashboard: the page was opened from the Dashboard (?from=dashboard), so the way back starts there. */
export function crumbsFor(
  pathname: string,
  names: { jobAddress: (jobId: string) => string | null; visitLabel: (visitId: string) => string | null },
  fromDashboard = false,
): Crumb[] {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "firms" || !parts[1]) return [];
  const base = `/firms/${parts[1]}`;
  const out: Crumb[] = [];
  const rest = parts.slice(2);
  if (rest.length === 0) out.push({ label: "Dashboard", href: base });
  else if (rest[0] === "jobs") {
    out.push(fromDashboard ? { label: "Dashboard", href: base } : { label: "Jobs", href: `${base}/jobs` });
    const jobId = rest[1];
    if (jobId === "new") out.push({ label: "New job", href: null });
    else if (jobId) {
      const job = `${base}/jobs/${jobId}`;
      const address = names.jobAddress(jobId);
      if (address) out.push({ label: address, href: job });
      const part = rest[2];
      if (part === "visits" && rest[3]) {
        const visit = `${job}/visits/${rest[3]}`;
        out.push({ label: names.visitLabel(rest[3]) ?? "Visit", href: visit });
        if (rest[4] && VISIT_PARTS[rest[4]]) out.push({ label: VISIT_PARTS[rest[4]], href: `${visit}/${rest[4]}` });
      } else if (part && JOB_PARTS[part]) {
        out.push({ label: JOB_PARTS[part], href: `${job}/${part}` });
        if (part === "visit" && rest[3]) out.push({ label: rest[3] === "samples" ? "Samples" : rest[3] === "photos" ? "Photos" : rest[3] === "setup" ? "Morning setup" : rest[3], href: null });
      }
    }
  } else if (PAGES[rest[0]]) out.push({ label: PAGES[rest[0]], href: `${base}/${rest[0]}` });
  // The last part is where you are: not a link.
  if (out.length) out[out.length - 1] = { ...out[out.length - 1], href: null };
  return out;
}
