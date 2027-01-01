"use client";
// Morning setup on the phone (offline step B2): the page's data plus this phone's own
// answers, those still waiting to send and those the server confirmed since the page
// (or the copy kept for no signal) was loaded. Without the second kind, a copy loaded
// before a briefing was saved would ask for that briefing again. Kept like a draft:
// deleted at check-out and sign-out, ignored after a day.
import { useContext, useMemo, useSyncExternalStore } from "react";
import { sameArea } from "@/lib/checks/scope";
import { type SetupData, withPhoneAnswers } from "@/lib/checks/setup-records";
import type { FieldSaveRequest } from "./field-save-types";
import type { BriefingRecord } from "./morning-setup";
import { isHeld, isSetupRequest, type SetupRequest } from "./outbox";
import { useWaitingList, WaitingUser } from "./outbox-store";

/** Under the drafts' prefix, so clearAllDrafts (use-draft.ts) deletes it too. */
const KEY = "onefield.draft.confirmed-setup";
const CHANGED = "onefield-confirmed-setup";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
type Confirmed = { at: number; request: SetupRequest };
const NONE: SetupRequest[] = [];

let cachedRaw: string | null = null;
let cached: SetupRequest[] = NONE;

function readConfirmed(): SetupRequest[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === cachedRaw) return cached;
    const list = raw ? (JSON.parse(raw) as { value: Confirmed[] }).value : [];
    cachedRaw = raw;
    cached = list.filter((c) => Date.now() - c.at < MAX_AGE_MS).map((c) => c.request);
    return cached;
  } catch {
    return NONE;
  }
}

/** Called once the server has confirmed a save (lib/db/use-field-save.ts). */
export function rememberConfirmed(request: FieldSaveRequest): void {
  if (!isSetupRequest(request)) return;
  try {
    const at = Date.now();
    const value = [...readConfirmed().filter((r) => r.visitId === request.visitId), request].map((r): Confirmed => ({ at, request: r }));
    window.localStorage.setItem(KEY, JSON.stringify({ at, value }));
  } catch {
    // Storage off or full: the page shows it once its data is loaded again.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** `waiting`: ids of the briefings, scopes, inspections... the server hasn't confirmed yet (never shown as saved). */
export function useSetupData(data: SetupData, visit: { id: string; jobId: string }, briefings: BriefingRecord[]): SetupData & { waiting: Set<string> } {
  const userId = useContext(WaitingUser);
  const list = useWaitingList();
  const confirmed = useSyncExternalStore(subscribe, readConfirmed, () => NONE);
  const { id, jobId } = visit;
  return useMemo(() => {
    const unsent = list
      .filter((w) => w.userId === userId && w.refused === null && !isHeld(list, w))
      .map((w) => w.request)
      .filter(isSetupRequest);
    const waiting = new Set(
      unsent.flatMap((r) => {
        switch (r.type) {
          case "save-briefing":
            return [r.briefingId];
          case "save-scope":
            return [r.scopeId];
          case "save-scope-change":
            return [r.changeId];
          case "save-inspection":
            return [r.inspectionId];
          case "save-recheck":
            return [r.recheckId];
        }
      }),
    );
    return { ...withPhoneAnswers(data, [...confirmed, ...unsent], { id, jobId }, briefings), waiting };
  }, [data, list, userId, confirmed, id, jobId, briefings]);
}


/** The visit's work areas to pick from, with the ones briefed on this phone that the page doesn't have yet. */
export function useSetupAreas(loaded: string[], visitId: string): string[] {
  const userId = useContext(WaitingUser);
  const list = useWaitingList();
  const confirmed = useSyncExternalStore(subscribe, readConfirmed, () => NONE);
  const mine = [...confirmed, ...list.flatMap((w) => (w.userId === userId && w.refused === null && isSetupRequest(w.request) ? [w.request] : []))];
  const areas = [...loaded];
  for (const r of mine) if (r.type === "save-briefing" && r.visitId === visitId && !areas.some((a) => sameArea(a, r.workArea))) areas.push(r.workArea);
  return areas;
}
