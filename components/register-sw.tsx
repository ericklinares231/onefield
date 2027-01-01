"use client";
// Turns on OneField's service worker (public/sw.js, offline step B): today's visit
// screen then opens with no signal. On a kept page's first load, before the worker
// was in charge, it asks the worker to keep it.
import { useEffect } from "react";

export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        if (document.querySelector("[data-onefield-keep]")) reg.active?.postMessage({ type: "keep", path: location.pathname });
      })
      .catch(() => {
        // No service worker (private browsing, old phone): the app still works with signal.
      });
  }, []);
  return null;
}
