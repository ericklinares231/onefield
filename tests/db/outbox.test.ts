// Offline step A: the "Waiting to send" list (lib/db/outbox.ts). Sent in order,
// stops with no signal, a turned-down entry doesn't hold up the next, nothing twice,
// only the person who tapped it sends it, a new worker's details never wait.
import { describe, expect, it } from "vitest";
import { addWaiting, canWait, describe as describeEntry, keyOf, sendInOrder, stillToSend, timeOf, type SendResult, type Store, type Waiting, type WaitingRequest } from "@/lib/db/outbox";

const VISIT = "00000000-0000-4000-8000-000000000001";
const ME = "user-me";
const memory = (): Store & { list: Waiting[] } => {
  const s = { list: [] as Waiting[], read: () => s.list, write: (l: Waiting[]) => void (s.list = l) };
  return s;
};
const checkIn: WaitingRequest = { type: "check-in", visitId: VISIT, jobId: "job-1", tappedAt: "2026-12-31T15:05:00.000Z" };
const note = (lineId: string, body = "Crew wetting the floor tile."): WaitingRequest => ({
  type: "add-note",
  lineId,
  visitId: VISIT,
  tappedAt: "2026-12-31T15:10:00.000Z",
  body,
  enteredLater: null,
  spoken: false,
});
const startPump: WaitingRequest = {
  type: "start-sample",
  sampleId: "s-1",
  visitId: VISIT,
  workArea: "Kitchen",
  sampleType: "BG",
  method: "PCM",
  location: "Center of kitchen",
  flowPre: "10.0",
  calibratedAt: null,
  tappedAt: "2026-12-31T15:05:00.000Z",
  enteredLater: null,
  utcOffsetMinutes: -300,
  worker: null,
};
const stopPump: WaitingRequest = { type: "stop-sample", sampleId: "s-1", visitId: VISIT, flowPost: "10.0", tappedAt: "2026-12-31T15:41:00.000Z", enteredLater: null };
const add = (s: Store, request: WaitingRequest, userId = ME) => addWaiting(s, { userId, firmId: "firm-1", request }, "2026-12-31T15:00:00.000Z");
const ok: SendResult = { ok: true };
const noSignal: SendResult = { ok: false, message: "Not saved.", reached: false };

describe("what can wait on the phone", () => {
  it("the live taps can; morning setup, counts and photos can't", () => {
    expect([checkIn, note("n1"), startPump, stopPump].every(canWait)).toBe(true);
    expect(canWait({ type: "check-out", visitId: VISIT, tappedAt: "x", enteredLater: null })).toBe(true);
    expect(canWait({ type: "count-sample", countId: "c", sampleId: "s-1", visitId: VISIT, fibers: "8.5", fields: "100", recountReason: null })).toBe(false);
    expect(canWait({ type: "remove-photo", photoId: "p", visitId: VISIT })).toBe(false);
  });
  it("a personal sample for a new worker needs signal (no name or SSN digits kept on the phone)", () => {
    const personal = { ...startPump, sampleType: "BZ", worker: { kind: "new" as const, workerId: "w", name: "Test Worker", last4: "1234" } };
    expect(canWait(personal)).toBe(false);
    expect(canWait({ ...personal, worker: { kind: "existing", workerId: "w" } })).toBe(true);
  });
});

describe("the list", () => {
  it("keeps the same entry once (a second tap or retry)", () => {
    const s = memory();
    add(s, note("n1"));
    add(s, note("n1"));
    expect(s.list).toHaveLength(1);
    expect(s.list[0].key).toBe(keyOf(note("n1")));
  });
  it("shows the tap time, or the time typed with a reason", () => {
    expect(timeOf(stopPump)).toBe("2026-12-31T15:41:00.000Z");
    const later: WaitingRequest = { ...stopPump, enteredLater: { at: "2026-12-31T14:00:00.000Z", reason: "Forgot to tap Stop" } };
    expect(timeOf(later)).toBe("2026-12-31T14:00:00.000Z");
    expect(describeEntry(startPump)).toBe("Start pump · BG · Kitchen · Center of kitchen");
  });
});

describe("sending", () => {
  it("sends in the order tapped, and keeps each entry's tap time and id", async () => {
    const s = memory();
    for (const r of [checkIn, startPump, note("n1"), stopPump]) add(s, r);
    const sent: WaitingRequest[] = [];
    const r = await sendInOrder(s, ME, async (w) => (sent.push(w.request), ok));
    expect(r).toEqual({ sent: 4, stopped: false });
    expect(sent).toEqual([checkIn, startPump, note("n1"), stopPump]);
    expect(s.list).toEqual([]);
  });
  it("stops at the first one with no signal; the rest wait, in order", async () => {
    const s = memory();
    for (const r of [checkIn, note("n1"), note("n2")]) add(s, r);
    let calls = 0;
    const r = await sendInOrder(s, ME, async () => (++calls === 1 ? ok : noSignal));
    expect(r).toEqual({ sent: 1, stopped: true });
    expect(calls).toBe(2);
    expect(s.list.map((w) => w.key)).toEqual([keyOf(note("n1")), keyOf(note("n2"))]);
  });
  it("a passing server problem also stops (tried again later), not turned down", async () => {
    const s = memory();
    add(s, note("n1"));
    await sendInOrder(s, ME, async () => ({ ok: false, message: "Not saved. Tap to retry.", tryAgain: true }));
    expect(s.list[0].refused).toBeNull();
  });
  it("a turned-down entry keeps the server's words and what was typed; the next still goes", async () => {
    const s = memory();
    add(s, note("n1", "Waste bagged."));
    add(s, note("n2"));
    const r = await sendInOrder(s, ME, async (w) => (w.key === keyOf(note("n1")) ? { ok: false, message: "That tap is too old to save as live." } : ok));
    expect(r.sent).toBe(1);
    expect(s.list).toHaveLength(1);
    expect(s.list[0].refused).toBe("That tap is too old to save as live.");
    expect(s.list[0].request).toEqual(note("n1", "Waste bagged."));
    expect(stillToSend(s.list, ME)).toEqual([]);
  });
  it("an entry added while sending is sent too, after the others", async () => {
    const s = memory();
    add(s, checkIn);
    const sent: string[] = [];
    await sendInOrder(s, ME, async (w) => {
      sent.push(w.key);
      if (w.key === keyOf(checkIn)) add(s, note("n9"));
      return ok;
    });
    expect(sent).toEqual([keyOf(checkIn), keyOf(note("n9"))]);
  });
  it("only sends the signed-in person's own entries", async () => {
    const s = memory();
    add(s, note("theirs"), "someone-else");
    add(s, note("mine"));
    const sent: string[] = [];
    await sendInOrder(s, ME, async (w) => (sent.push(w.key), ok));
    expect(sent).toEqual([keyOf(note("mine"))]);
    expect(s.list.map((w) => w.userId)).toEqual(["someone-else"]);
  });
});
