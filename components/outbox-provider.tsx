"use client";
// Wraps the screens where live taps can wait on the phone (offline step A): the
// visit and Start a sample. Sends the waiting entries when the page opens, when
// the phone says signal is back, and when the app comes back to the front (never
// on a timer); after anything was saved, the page reloads its data.
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { sendWaiting, WaitingUser } from "@/lib/db/outbox-store";

export function OutboxProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    const send = () => {
      if (navigator.onLine === false) return;
      void sendWaiting(userId).then((r) => {
        if (r.sent > 0) router.refresh();
      });
    };
    const visible = () => {
      if (document.visibilityState === "visible") send();
    };
    send();
    window.addEventListener("online", send);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", send);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [userId, router]);
  return <WaitingUser.Provider value={userId}>{children}</WaitingUser.Provider>;
}
