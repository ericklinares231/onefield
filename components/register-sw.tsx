"use client";
// Turns on OneField's service worker (public/sw.js, offline step B): today's visit
// screen then opens with no signal. Only in the built app: with `next dev` it would
// keep serving old code after edits, so there any worker is turned off.
import { useEffect } from "react";

export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => void r.unregister()));
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // No service worker (private browsing, old phone): the app still works with signal.
    });
  }, []);
  return null;
}
