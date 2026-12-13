"use client";
// "Before saving: …" on a field form. Scrolls itself into the middle of the
// screen when it appears, so it's never hidden under the buttons pinned at the
// bottom (found in the Test-firm browser run, 2026-12-12: a tech tapped Save
// and saw nothing happen).
import { useEffect, useRef } from "react";
import { Flag } from "./flag";

export function FixProblem({ children }: { children: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [children]);
  return (
    <div ref={ref}>
      <Flag kind="fix" role="alert">
        {children}
      </Flag>
    </div>
  );
}
