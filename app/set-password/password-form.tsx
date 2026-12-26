"use client";
// The two password boxes. Typed text stays in the boxes when there's a problem.
import Link from "next/link";
import { useActionState } from "react";
import { Flag } from "@/components/flag";
import ui from "@/components/ui.module.css";
import { savePassword, type SetPasswordState } from "./actions";

export function PasswordForm({ changing }: { changing: boolean }) {
  const [state, action, pending] = useActionState<SetPasswordState, FormData>(savePassword, { problem: null });
  return (
    <form action={action} className={ui.stack}>
      <label htmlFor="password" className={ui.label}>
        {changing ? "New password" : "Password"} (at least 10 characters)
      </label>
      <input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className={ui.input} />
      <label htmlFor="again" className={ui.label}>
        Type it again
      </label>
      <input id="again" name="again" type="password" autoComplete="new-password" required minLength={10} className={ui.input} />
      {state.problem && (
        <Flag kind="fix" role="alert">
          {state.problem}
        </Flag>
      )}
      <button type="submit" className={ui.primary} disabled={pending}>
        {pending ? "Saving…" : "Save password"}
      </button>
      <Link href="/" className={ui.secondary} style={{ textAlign: "center", textDecoration: "none", display: "block", padding: "12px" }}>
        {changing ? "Cancel" : "Not now"}
      </Link>
    </form>
  );
}
