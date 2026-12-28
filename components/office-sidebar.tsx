"use client";
// The desktop sidebar (office, on a computer): the pages, then every job grouped by
// its latest activity (lib/calc/date-groups.ts). The job that's open is broken down
// into its visits by date, its final report and its materials; a dot marks what's
// waiting for a signature. Closed jobs are folded away. The account is at the bottom.

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { BrandWordmark } from "@/components/brand-wordmark";
import { SignOutButton } from "@/components/sign-out-button";
import { groupJobs } from "@/lib/calc/date-groups";
import type { JobBreakdown, SidebarJob } from "@/lib/db/sidebar";
import s from "./office-shell.module.css";

export type SidebarProps = {
  firmId: string;
  firmName: string;
  isAdmin: boolean;
  who: string;
  jobs: SidebarJob[];
  /** The open job (from the page address) and its parts, once loaded. */
  openJobId: string | null;
  breakdown: JobBreakdown | null;
  pathname: string;
  query: string;
  /** The sidebar couldn't load or refresh: said, so stale dots aren't trusted. */
  failed: boolean;
};

// The date groups depend on the reader's time zone: worked out only in the browser
// (the server may be in another zone), a plain newest-first list until then.
const noSubscribe = () => () => {};
const useInBrowser = () => useSyncExternalStore(noSubscribe, () => true, () => false);

/** "Dec 27, 9:05 AM · Test Tech One" (check-in, local time): the visit's name in the sidebar and the top bar. */
export const visitLabel = (v: { checkedInAt: string; who: string }) =>
  `${new Date(v.checkedInAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · ${v.who}`;

/** The street part of an address ("100 Example Way"); the whole address shows on hover. */
const street = (address: string) => address.split(",")[0].trim() || address;

function Dot({ label }: { label: string }) {
  return <span className={s.dot} role="img" aria-label={label} title={label} />;
}

export function OfficeSidebar(p: SidebarProps) {
  const base = `/firms/${p.firmId}`;
  const at = (href: string) => (p.pathname === href ? "page" : undefined);
  const q = p.query.trim().toLowerCase();
  const shown = q
    ? p.jobs.filter((j) => [j.address, j.clientName, j.jobNumber ?? ""].some((t) => t.toLowerCase().includes(q)))
    : p.jobs;
  const inBrowser = useInBrowser();
  const groups = inBrowser
    ? groupJobs(shown, new Date())
    : [{ group: "Recent" as const, jobs: [...shown].sort((a, b) => Date.parse(b.lastActivity) - Date.parse(a.lastActivity)) }];

  const jobRow = (j: SidebarJob) => {
    const href = `${base}/jobs/${j.id}`;
    const open = j.id === p.openJobId;
    const b = open ? p.breakdown : null;
    return (
      <li key={j.id}>
        <Link href={href} className={`${s.item} ${open ? s.itemOpen : ""}`} aria-current={at(href)} title={j.address}>
          <span className={s.ellipsis}>{street(j.address)}</span>
        </Link>
        {open && b && (
          <ul className={s.sub}>
            {b.visits.map((v) => {
              const vh = `${href}/visits/${v.id}`;
              return (
                <li key={v.id}>
                  <Link href={vh} className={s.subItem} aria-current={p.pathname.startsWith(vh) ? "page" : undefined}>
                    <span className={s.ellipsis}>
                      {visitLabel(v)}
                      {v.open ? " (on site)" : ""}
                    </span>
                    {v.toSign && <Dot label="Daily log to sign" />}
                  </Link>
                </li>
              );
            })}
            {j.asbestos && b.report.exists && (
              <li>
                <Link href={`${href}/report`} className={s.subItem} aria-current={at(`${href}/report`)}>
                  <span className={s.ellipsis}>Final report</span>
                  {b.report.toSign && <Dot label="Final report to sign" />}
                </Link>
              </li>
            )}
            <li>
              <Link href={`${href}#materials`} className={s.subItem}>
                <span className={s.ellipsis}>Materials &amp; setup</span>
              </Link>
            </li>
          </ul>
        )}
      </li>
    );
  };

  return (
    <nav className={s.sidebar} aria-label="OneField">
      <div className={s.brand}>
        <BrandWordmark />
        <span className={s.firm}>{p.firmName}</span>
      </div>
      <ul className={s.nav}>
        <li>
          <Link href={base} className={s.item} aria-current={at(base)}>
            Dashboard
          </Link>
        </li>
        <li>
          <Link href={`${base}/jobs`} className={s.item} aria-current={at(`${base}/jobs`)}>
            Jobs
          </Link>
        </li>
        {p.isAdmin && (
          <li>
            <Link href={`${base}/team`} className={s.item} aria-current={at(`${base}/team`)}>
              Team
            </Link>
          </li>
        )}
      </ul>

      <div className={s.jobsHead}>
        <span className={s.groupTitle}>{q ? `Jobs matching "${p.query.trim()}"` : "Jobs"}</span>
        <Link href={`${base}/jobs/new`} className={s.newJob} aria-label="New job" title="New job">
          +
        </Link>
      </div>
      {p.failed && (
        <p className={s.failed} role="alert">
          The sidebar couldn&apos;t refresh. Reload the page.
        </p>
      )}
      {shown.length === 0 && <p className={s.empty}>{q ? "No job matches." : "No jobs yet."}</p>}
      {groups.filter((g) => g.jobs.length > 0).map((g) =>
        g.group === "Closed" && !g.jobs.some((j) => j.id === p.openJobId) && !q ? (
          <details key={g.group} className={s.group}>
            <summary className={s.groupTitle}>
              Closed ({g.jobs.length})
            </summary>
            <ul className={s.nav}>{g.jobs.map(jobRow)}</ul>
          </details>
        ) : (
          <div key={g.group} className={s.group}>
            <span className={s.groupTitle}>{g.group}</span>
            <ul className={s.nav}>{g.jobs.map(jobRow)}</ul>
          </div>
        ),
      )}

      {p.isAdmin && (
        <div className={s.group}>
          <span className={s.groupTitle}>Settings</span>
          <ul className={s.nav}>
            {(
              [
                ["minimums", "Sampling minimums"],
                ["report-wording", "Report wording"],
                ["worker-data", "Worker data"],
                ["saves", "Field saves"],
              ] as const
            ).map(([path, label]) => (
              <li key={path}>
                <Link href={`${base}/${path}`} className={s.item} aria-current={at(`${base}/${path}`)}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={s.account}>
        <span className={s.ellipsis} title={p.who}>
          {p.who}
        </span>
        <div className={s.accountLinks}>
          <Link href="/">All firms</Link>
          <Link href="/set-password">Password</Link>
          <SignOutButton className={s.signOut} />
        </div>
      </div>
    </nav>
  );
}
