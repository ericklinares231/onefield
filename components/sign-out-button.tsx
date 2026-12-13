"use client";
// Sign out. Deletes any unsaved drafts kept on this phone first (techs use
// their own phones, sometimes for more than one firm).
import type { FormEvent } from "react";
import { clearAllDrafts } from "@/lib/db/use-draft";

/** Waits until the drafts (and kept photos) are deleted, then signs out. */
async function signOut(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const form = e.currentTarget;
  await clearAllDrafts();
  form.submit();
}

export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action="/auth/signout" method="post" onSubmit={(e) => void signOut(e)}>
      <button type="submit" className={className}>
        Sign out
      </button>
    </form>
  );
}
