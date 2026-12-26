"use client";
// The full name box. What was typed stays in the box when there's a problem.
import Link from "next/link";
import { useActionState } from "react";
import { Flag } from "@/components/flag";
import ui from "@/components/ui.module.css";
import { saveName, type NameState } from "./actions";

export function NameForm({ current, next }: { current: string | null; next: string }) {
  const [state, action, pending] = useActionState<NameState, FormData>(saveName, { problem: null });
  return (
    <form action={action} className={ui.stack}>
      <input type="hidden" name="next" value={next} />
      <label htmlFor="name" className={ui.label}>
        Full name (first and last)
      </label>
      <input id="name" name="name" defaultValue={current ?? ""} autoComplete="name" required maxLength={120} className={ui.input} />
      {state.problem && (
        <Flag kind="fix" role="alert">
          {state.problem}
        </Flag>
      )}
      <button type="submit" className={ui.primary} disabled={pending}>
        {pending ? "Saving…" : "Save my name"}
      </button>
      <Link href={next} className={ui.secondary} style={{ textAlign: "center", textDecoration: "none", display: "block", padding: "12px" }}>
        Back
      </Link>
    </form>
  );
}
