"use client";
// Sign out. Deletes any unsaved drafts kept on this phone first (techs use
// their own phones, sometimes for more than one firm). Not while live taps are
// still waiting to be sent (offline step A): signing out would delete them.
import { type FormEvent, useContext, useState } from "react";
import { phoneStore, WaitingUser } from "@/lib/db/outbox-store";
import { clearAllDrafts } from "@/lib/db/use-draft";

export function SignOutButton({ className }: { className?: string }) {
  // On the home screen: the signed-in person (their waiting entries are listed there).
  const userId = useContext(WaitingUser);
  const [blocked, setBlocked] = useState<number | null>(null);

  /** Waits until the drafts (and kept photos) are deleted, then signs out. */
  async function signOut(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    // Their own entries, sent or turned down (another person's stay on the phone for them).
    const waiting = phoneStore.read().filter((w) => userId === null || w.userId === userId).length;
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
          {blocked === 1 ? "1 entry isn't" : `${blocked} entries aren't`} saved yet (see Waiting to send). Send {blocked === 1 ? "it" : "them"}, or
          remove one that wasn&apos;t saved, before signing out: signing out would delete {blocked === 1 ? "it" : "them"} from this phone.
        </p>
      )}
    </form>
  );
}
