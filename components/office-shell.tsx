"use client";
// The office pages on a computer: the sidebar on the left, a top bar (hide the
// sidebar, where you are, search jobs) and the page. On a phone or tablet (under
// 1024 px) only the page shows, exactly as before. The sidebar's jobs and the open
// job's parts are asked again on every page change, so they stay current without a
// timer.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { loadJobBreakdown, loadSidebarJobs } from "@/app/firms/[firmId]/sidebar-actions";
import type { JobBreakdown, SidebarJob } from "@/lib/db/sidebar";
import { crumbsFor } from "./office-crumbs";
import { OfficeSidebar, visitLabel } from "./office-sidebar";
import s from "./office-shell.module.css";

type Props = { firmId: string; firmName: string; isAdmin: boolean; who: string; jobs: SidebarJob[]; children: React.ReactNode };

const COLLAPSED_KEY = "onefield:sidebar-collapsed";
const listeners = new Set<() => void>();
function subscribeCollapsed(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return memory ?? false; // storage blocked: this page's choice, else shown
  }
}
function writeCollapsed(value: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, value ? "1" : "0");
  } catch {
    /* storage blocked: still changes for this page */
  }
  memory = value;
  for (const fn of listeners) fn();
}
let memory: boolean | null = null;

export function OfficeShell(p: Props) {
  const pathname = usePathname();
  const fromDashboard = useSearchParams().get("from") === "dashboard";
  const [jobs, setJobs] = useState(p.jobs);
  const [breakdown, setBreakdown] = useState<{ jobId: string; parts: JobBreakdown } | null>(null);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);

  const openJobId = pathname.match(/\/jobs\/([0-9a-f-]{36})/)?.[1] ?? null;

  // Every page change: the job list again, and the open job's parts.
  useEffect(() => {
    let live = true;
    loadSidebarJobs(p.firmId).then((j) => live && setJobs(j), (e) => console.error(`Sidebar jobs: ${String(e)}`));
    if (openJobId) {
      loadJobBreakdown(p.firmId, openJobId).then(
        (parts) => live && setBreakdown(parts ? { jobId: openJobId, parts } : null),
        (e) => console.error(`Sidebar job parts: ${String(e)}`),
      );
    }
    return () => {
      live = false;
    };
  }, [p.firmId, pathname, openJobId]);

  // The sidebar hidden or shown is remembered on this computer (a convenience only).
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const toggle = () => writeCollapsed(!collapsed);

  // Cmd/Ctrl+K: search jobs.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (collapsed) toggle();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const parts = breakdown && breakdown.jobId === openJobId ? breakdown.parts : null;
  const crumbs = crumbsFor(pathname, {
    jobAddress: (id) => jobs.find((j) => j.id === id)?.address ?? null,
    visitLabel: (id) => {
      const v = parts?.visits.find((x) => x.id === id);
      return v ? visitLabel(v) : null;
    },
  }, fromDashboard);

  return (
    <div className={s.shell} data-office-shell="" data-collapsed={collapsed ? "true" : "false"}>
      {!collapsed && (
        <OfficeSidebar
          firmId={p.firmId}
          firmName={p.firmName}
          isAdmin={p.isAdmin}
          who={p.who}
          jobs={jobs}
          openJobId={openJobId}
          breakdown={parts}
          pathname={pathname}
          query={query}
        />
      )}
      <div className={s.content}>
        <header className={s.topbar}>
          <button type="button" className={s.toggle} onClick={toggle} aria-label={collapsed ? "Show the sidebar" : "Hide the sidebar"} title={collapsed ? "Show the sidebar" : "Hide the sidebar"}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <rect x="1.5" y="2.5" width="15" height="13" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <line x1="6.5" y1="2.5" x2="6.5" y2="15.5" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
          <nav aria-label="Where you are" className={s.crumbs}>
            {crumbs.map((c, i) => (
              <span key={`${i}-${c.label}`} className={s.crumb}>
                {i > 0 && <span className={s.sep} aria-hidden="true">›</span>}
                {c.href ? (
                  <Link href={c.href}>{c.label}</Link>
                ) : (
                  <span aria-current="page" className={s.here}>
                    {c.label}
                  </span>
                )}
              </span>
            ))}
          </nav>
          <label className={s.search}>
            <span className={s.srOnly}>Search jobs</span>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <line x1="11" y1="11" x2="14.5" y2="14.5" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <input
              ref={search}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (collapsed) toggle();
              }}
              placeholder="Search jobs…"
              aria-label="Search jobs by address, client or job number"
            />
            <kbd className={s.kbd}>⌘K</kbd>
          </label>
        </header>
        <div className={s.page}>{p.children}</div>
      </div>
    </div>
  );
}
