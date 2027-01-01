// Offline step A: the "Waiting to send" list (lib/db/outbox.ts). Sent in order,
// stops with no signal, a turned-down entry doesn't hold up the next, nothing twice,
// only the person who tapped it sends it, a new worker's details never wait.
import { describe, expect, it } from "vitest";
import { addWaiting, canWait, describe as describeEntry, heldBehind, heldKeys, keyOf, MAX_TRIES, NOT_SENT_AFTER_TRIES, retryWaiting, sendInOrder, stillToSend, timeOf, type SendResult, type Store, type Waiting, type WaitingRequest } from "@/lib/db/outbox";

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
  it("the live taps can; counts and photos can't", () => {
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
  it("a new try replaces one the server turned down (e.g. Stop pump done again), at the end", async () => {
    const s = memory();
    add(s, stopPump);
    add(s, note("n1"));
    await sendInOrder(s, ME, async (w) => (w.key === keyOf(stopPump) ? { ok: false, message: "Stop before start." } : noSignal));
    expect(s.list[0].refused).toBe("Stop before start.");
    const again = { ...stopPump, flowPost: "9.8", tappedAt: "2026-12-31T15:50:00.000Z" };
    add(s, again);
    expect(s.list.map((w) => [w.key, w.refused])).toEqual([
      [keyOf(note("n1")), null],
      [keyOf(stopPump), null],
    ]);
    expect(s.list[1].request).toEqual(again);
  });
  it("shows the tap time, or the time typed with a reason", () => {
    const Q = "2026-12-31T15:00:00.000Z";
    expect(timeOf({ request: stopPump, queuedAt: Q })).toBe("2026-12-31T15:41:00.000Z");
    const size: WaitingRequest = { type: "set-clearance-area", areaId: "a", visitId: VISIT, workArea: "Kitchen", squareFeet: "125" };
    expect(timeOf({ request: size, queuedAt: Q })).toBe(Q); // no tap time: when it was kept
    const later: WaitingRequest = { ...stopPump, enteredLater: { at: "2026-12-31T14:00:00.000Z", reason: "Forgot to tap Stop" } };
    expect(timeOf({ request: later, queuedAt: Q })).toBe("2026-12-31T14:00:00.000Z");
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
  it("a passing server problem 3 times: shown as not saved, and the rest go; Try again puts it back", async () => {
    const s = memory();
    add(s, note("stuck"));
    add(s, note("next"));
    const passing: SendResult = { ok: false, message: "Not saved. Tap to retry.", tryAgain: true };
    for (let i = 1; i < MAX_TRIES; i++) {
      expect(await sendInOrder(s, ME, async () => passing)).toEqual({ sent: 0, stopped: true });
      expect(s.list[0].refused).toBeNull();
    }
    const r = await sendInOrder(s, ME, async (w) => (w.key === keyOf(note("stuck")) ? passing : ok));
    expect(r.sent).toBe(1);
    expect(s.list).toHaveLength(1);
    expect(s.list[0].refused).toBe(NOT_SENT_AFTER_TRIES);
    retryWaiting(s, keyOf(note("stuck")));
    expect(stillToSend(s.list, ME)).toHaveLength(1);
    expect(s.list[0].tries).toBe(0);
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

describe("morning setup waits too (offline step B2)", () => {
  const live = { visitId: VISIT, tappedAt: "2026-12-31T12:00:00.000Z", enteredLater: null };
  const briefing = { type: "save-briefing", briefingId: "b1", workArea: "Kitchen", answers: { supervisorName: "Test Supervisor" }, carriedFrom: null, confirmations: null, ...live } as unknown as WaitingRequest;
  const inspection: WaitingRequest = { type: "save-inspection", inspectionId: "i1", briefingId: "b1", ...live, manometer: { typed: "-0.012" }, crew: { licensed: true, workers: "3" }, items: [], workAuthorized: false, notAuthorizedReason: null };
  const recheck: WaitingRequest = { type: "save-recheck", recheckId: "r1", inspectionId: "i1", ...live, cause: "Hose off", fix: "Hose taped", typed: "-0.025", workAuthorized: true };
  const out: WaitingRequest = { type: "check-out", visitId: VISIT, tappedAt: "2026-12-31T19:00:00.000Z", enteredLater: null };
  const turnDown = (type: string) => async (w: Waiting): Promise<SendResult> => (w.request.type === type ? { ok: false, message: "Turned down." } : ok);

  it("sent in order", async () => {
    const s = memory();
    for (const r of [briefing, inspection, recheck]) add(s, r);
    const sent: string[] = [];
    await sendInOrder(s, ME, async (w) => (sent.push(w.request.type), ok));
    expect(sent).toEqual(["save-briefing", "save-inspection", "save-recheck"]);
  });
  it("a turned-down briefing holds what builds on it and the check-out, not a note; nothing held is sent", async () => {
    const s = memory();
    for (const r of [briefing, inspection, recheck, note("n1"), out]) add(s, r);
    await sendInOrder(s, ME, turnDown("save-briefing"));
    expect(s.list.map((w) => [w.request.type, w.refused !== null, heldKeys(s.list, ME).has(w.key)])).toEqual([
      ["save-briefing", true, false],
      ["save-inspection", false, true],
      ["save-recheck", false, true],
      ["check-out", false, true],
    ]);
    expect(stillToSend(s.list, ME)).toEqual([]);
    expect(heldBehind(s.list, ME, out)).toBe(true);
    expect(heldBehind(s.list, "someone-else", out)).toBe(false);
  });
  it("try again that works lets the rest go", async () => {
    const s = memory();
    for (const r of [briefing, inspection, recheck, out]) add(s, r);
    await sendInOrder(s, ME, turnDown("save-briefing"));
    retryWaiting(s, "save-briefing:b1");
    expect((await sendInOrder(s, ME, async () => ok)).sent).toBe(4);
    expect(s.list).toEqual([]);
  });
  it("setup redone while the check-out waits goes before it", async () => {
    const s = memory();
    for (const r of [briefing, inspection, out]) add(s, r);
    await sendInOrder(s, ME, turnDown("save-briefing"));
    add(s, { ...briefing, briefingId: "b2" } as WaitingRequest);
    add(s, { ...inspection, inspectionId: "i2", briefingId: "b2" } as WaitingRequest);
    expect(s.list.at(-1)?.request.type).toBe("check-out");
    s.write(s.list.filter((w) => w.refused === null && !w.key.endsWith(":i1")));
    const sent: string[] = [];
    await sendInOrder(s, ME, async (w) => (sent.push(w.key), ok));
    expect(sent).toEqual(["save-briefing:b2", "save-inspection:i2", `check-out:${VISIT}`]);
  });
  it("a long day's list stays quick (200 entries)", () => {
    const s = memory();
    for (let i = 0; i < 200; i++) add(s, i % 2 ? note(`n${i}`) : ({ ...inspection, inspectionId: `i${i}`, briefingId: `b${i}` } as WaitingRequest));
    const from = performance.now();
    expect(stillToSend(s.list, ME)).toHaveLength(200);
    expect(performance.now() - from).toBeLessThan(50);
  });
  it("adding to today's scope twice is two entries", () => {
    const scope = (item: string) => ({ type: "save-scope", scopeId: "s1", items: [{ id: item }] }) as unknown as WaitingRequest;
    expect(keyOf(scope("x1"))).not.toBe(keyOf(scope("x2")));
  });
});
