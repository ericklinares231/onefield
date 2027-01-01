"use client";
// Wraps the screens where live taps can wait on the phone (offline step A): the
// visit and Start a sample. Sends the waiting entries when the page opens, when
// the phone says signal is back, and when the app comes back to the front (never
// on a timer); after anything was saved (by any send), the page reloads its data.
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { SENT, sendWaiting, WaitingUser } from "@/lib/db/outbox-store";

export function OutboxProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    const send = () => {
      if (navigator.onLine === false) return;
      void sendWaiting(userId);
    };
    // Anything saved, by whichever send (a new tap starts one too): show what's saved now.
    const sent = () => router.refresh();
    const visible = () => {
      if (document.visibilityState === "visible") send();
    };
    send();
    window.addEventListener("online", send);
    window.addEventListener(SENT, sent);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", send);
      window.removeEventListener(SENT, sent);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [userId, router]);
  return <WaitingUser.Provider value={userId}>{children}</WaitingUser.Provider>;
}
