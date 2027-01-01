"use client";
// Marks a page as today's open visit, so the phone may keep a copy of it for when
// there's no signal (public/sw.js, offline step B). Only on the visit you're checked
// in to and its Start a sample screen; nothing else is kept. Each time the page is
// shown or changes (check-in, a save), it asks the phone to refresh its copy (the
// worker reloads it at most every 2 minutes).
import { useEffect } from "react";

export function KeepOnPhone({ visitId }: { visitId: string }) {
  useEffect(() => {
    navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage({ type: "keep", path: location.pathname })).catch(() => {});
  });
  return <div hidden data-onefield-keep={visitId} />;
}
