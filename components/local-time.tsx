"use client";
// Shows a stored time in the phone's or computer's own time zone. The server
// doesn't know where the reader is, so the time is filled in once the page is
// in the browser (never a guessed time zone).
import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

export function LocalTime({ iso, withDate = false }: { iso: string; withDate?: boolean }) {
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const d = new Date(iso);
  const text = !inBrowser
    ? ""
    : withDate
      ? d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
      : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return <time dateTime={iso}>{text}</time>;
}
