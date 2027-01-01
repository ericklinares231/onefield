"use client";
// Sign out. Deletes any unsaved drafts kept on this phone first (techs use
// their own phones, sometimes for more than one firm). Not while live taps are
// still waiting to be sent (offline step A): signing out would delete them.
import { type FormEvent, useState } from "react";
import { phoneStore } from "@/lib/db/outbox-store";
import { clearAllDrafts } from "@/lib/db/use-draft";

export function SignOutButton({ className }: { className?: string }) {
  const [blocked, setBlocked] = useState<number | null>(null);

  /** Waits until the drafts (and kept photos) are deleted, then signs out. */
  async function signOut(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const waiting = phoneStore.read().length;
    if (waiting > 0) return setBlocked(waiting);
    await clearAllDrafts();
    form.submit();
  }

  return (
    <form action="/auth/signout" method="post" onSubmit={(e) => void signOut(e)}>
      <button type="submit" className={className}>
        Sign out
      </button>
      {blocked !== null && (
        <p role="alert" style={{ margin: "4px 0 0" }}>
          {blocked === 1 ? "1 entry hasn't" : `${blocked} entries haven't`} been sent yet (Waiting to send, on the visit screen). Get signal
          first: signing out would delete {blocked === 1 ? "it" : "them"} from this phone.
        </p>
      )}
    </form>
  );
}
