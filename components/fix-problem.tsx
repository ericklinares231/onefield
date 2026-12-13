"use client";
// "Before saving: …" on a field form. Scrolls itself into the middle of the
// screen whenever it's shown, so it's never hidden under the buttons pinned at
// the bottom (found in the Test-firm browser run, 2026-12-12: a tech tapped
// Save and saw nothing happen). Each failed tap is a new message (useProblem),
// so tapping Save again with the same problem scrolls to it again.
import { useCallback, useEffect, useRef, useState } from "react";
import { Flag } from "./flag";

export type Problem = { text: string } | null;

/** Like useState for the form's problem text, but every setProblem(text) is a new showing. */
export function useProblem() {
  const [problem, set] = useState<Problem>(null);
  const setProblem = useCallback((text: string | null) => set(text === null ? null : { text }), []);
  return [problem, setProblem] as const;
}

export function FixProblem({ problem }: { problem: Problem }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (problem) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [problem]);
  if (!problem) return null;
  return (
    <div ref={ref}>
      <Flag kind="fix" role="alert">
        {problem.text}
      </Flag>
    </div>
  );
}
