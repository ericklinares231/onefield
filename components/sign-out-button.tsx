"use client";
// Sign out. Deletes any unsaved drafts kept on this phone first (techs use
// their own phones, sometimes for more than one firm).
import { clearAllDrafts } from "@/lib/db/use-draft";

export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action="/auth/signout" method="post" onSubmit={() => clearAllDrafts()}>
      <button type="submit" className={className}>
        Sign out
      </button>
    </form>
  );
}
