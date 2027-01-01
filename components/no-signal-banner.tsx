"use client";
// Shown when the phone opened its kept copy of today's visit because there was no
// signal (public/sw.js puts the time it was loaded in the copy). Once the server can
// be reached again (the phone says signal is back, the app comes to the front, or a
// waiting tap was sent), the waiting taps are sent, the screen's data is reloaded in
// place (nothing being typed or sent is cut off) and the banner goes.
import { useRouter } from "next/navigation";
import { useContext, useEffect, useState, useSyncExternalStore } from "react";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import { SENT, sendWaiting, WaitingUser } from "@/lib/db/outbox-store";

const noSubscribe = () => () => {};
const copyAt = () => (window as unknown as { __onefieldCopyAt?: string }).__onefieldCopyAt ?? null;

/** The server answers (the app manifest: tiny, no firm data, never kept by the worker). */
async function reachable(): Promise<boolean> {
  try {
    return (await fetch("/manifest.webmanifest", { cache: "no-store" })).ok;
  } catch {
    return false;
  }
}

export function NoSignalBanner() {
  const router = useRouter();
  const at = useSyncExternalStore(noSubscribe, copyAt, () => null);
  const userId = useContext(WaitingUser);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!at) return;
    let done = false;
    const back = async () => {
      if (done || !(await reachable())) return;
      done = true;
      // Gone for good: morning setup's steps each draw this banner anew.
      delete (window as unknown as { __onefieldCopyAt?: string }).__onefieldCopyAt;
      if (userId) await sendWaiting(userId);
      setFresh(true);
      router.refresh();
    };
    const visible = () => {
      if (document.visibilityState === "visible") void back();
    };
    const check = () => void back();
    window.addEventListener("online", check);
    window.addEventListener(SENT, check);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener(SENT, check);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [at, userId, router]);
  if (!at || fresh) return null;
  return (
    <Flag kind="waiting" role="status">
      No signal: showing what was loaded at <LocalTime iso={at} />. New entries wait on this phone and are sent when signal comes back.
    </Flag>
  );
}
