"use client";
// Shown when the phone opened its kept copy of today's visit because there was no
// signal (public/sw.js puts the time it was loaded in the copy). When signal comes
// back, the waiting taps are sent first, then the screen reloads fresh from the
// server (unsaved answers are kept).
import { useContext, useEffect, useSyncExternalStore } from "react";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import { sendWaiting, WaitingUser } from "@/lib/db/outbox-store";

const noSubscribe = () => () => {};
const copyAt = () => (window as unknown as { __onefieldCopyAt?: string }).__onefieldCopyAt ?? null;

export function NoSignalBanner() {
  const at = useSyncExternalStore(noSubscribe, copyAt, () => null);
  const userId = useContext(WaitingUser);
  useEffect(() => {
    if (!at) return;
    // Reloading mid-send would cut the sends off: send first (the same run as the page's own).
    const back = () => void (userId ? sendWaiting(userId) : Promise.resolve()).finally(() => window.location.reload());
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [at, userId]);
  if (!at) return null;
  return (
    <Flag kind="waiting" role="status">
      No signal: showing what was loaded at <LocalTime iso={at} />. New entries wait on this phone and are sent when signal comes back.
    </Flag>
  );
}
