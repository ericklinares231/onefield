"use client";
// Moving between morning setup's screens (?area=..., &step=...) on the phone itself: every
// work area's data is already on the page, so no request is made and it works with no
// signal (offline step B2). The address still changes, so Back and a reload keep the place.
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

export function openSetup(href: string, how: "push" | "replace" = "push"): void {
  const url = href === "?" ? window.location.pathname : href;
  if (how === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
  window.scrollTo(0, 0);
}

export function SetupLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        openSetup(href);
      }}
    >
      {children}
    </a>
  );
}

/** After a save: on to the next screen; the page's data is loaded again only if the server has it. */
export function useSetupDone() {
  const router = useRouter();
  return (result: "saved" | "waiting", href?: string) => {
    if (href) openSetup(href, "replace");
    if (result === "saved") router.refresh();
  };
}
