"use client";
// Start a sample, one step per screen: type (and PCM/TEM) → worker (personal
// and excursion samples) → where → containment size (first clearance sample in
// a work area) → pump flow and calibration → Start pump. A field blank has no
// pump. Answers are kept on the phone until the server confirms (a new
// worker's name and SSN last 4 too, owner's choice, but dropped after 24
// hours); the sample ID (MMDDYY-NN) is given when it's saved. With no signal, the
// start waits on the phone (offline step A; not for a new worker) and can be stopped.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BottomBar, FieldPage } from "@/components/field-page";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import { METHODS, type Method, readFlow, readSquareFeet } from "@/lib/checks/samples";
import { checkShortText } from "@/lib/checks/short-text";
import { readLast4, readWorkerName, workerLabel } from "@/lib/checks/worker";
import type { WorkerPick } from "@/lib/db/field-save-types";
import type { JobWorker } from "@/lib/db/workers";
import { PumpStep } from "./pump-step";
import { StartSummary } from "./start-summary";
import { WorkerStep } from "./worker-step";
import { useDraft } from "@/lib/db/use-draft";
import { useFieldSave } from "@/lib/db/use-field-save";
import type { SampleType } from "@/lib/db/samples";
import { enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { SaveStatus } from "@/components/save-status";
import { FixProblem, useProblem } from "@/components/fix-problem";
import { WaitingPanel } from "@/components/waiting-panel";
import { WaitingSamples } from "@/components/waiting-samples";

type Screen = "type" | "worker" | "where" | "size" | "pump" | "start";
/** A typed worker's name and last 4 are dropped from the phone after this long. */
const WORKER_DRAFT_MS = 24 * 60 * 60 * 1000;
type Draft = {
  sampleId: string;
  areaId: string;
  screen: Screen;
  type: string | null;
  method: Method | null;
  workArea: string;
  location: string;
  squareFeet: string;
  flow: string;
  calibratedAt: string | null;
  later: LaterState;
  worker: WorkerPick | null;
  /** When a new worker's name and last 4 were first typed. */
  workerTypedAt: string | null;
  /** The first Start pump tap; every retry sends this same time. */
  tappedAt: string | null;
};

type Props = {
  firmId: string;
  visitId: string;
  visitHref: string;
  types: SampleType[];
  workAreas: string[];
  /** Containment sizes already recorded today, by work area. */
  sizes: Record<string, number>;
  /** The job's personal-sample workers (initials and number only). */
  workers: JobWorker[];
};

export function StartSampleFlow({ firmId, visitId, visitHref, types, workAreas, sizes, workers }: Props) {
  const router = useRouter();
  const save = useFieldSave(firmId);
  const draft = useDraft<Draft>(`${visitId}:sample`, () => ({
    sampleId: crypto.randomUUID(),
    areaId: crypto.randomUUID(),
    screen: "type",
    type: null,
    method: null,
    workArea: workAreas.length === 1 ? workAreas[0] : "",
    location: "",
    squareFeet: "",
    flow: "",
    calibratedAt: null,
    later: NOT_LATER,
    worker: null,
    workerTypedAt: null,
    tappedAt: null,
  }));
  const d = draft.value;
  const set = (p: Partial<Draft>) => draft.setValue((x) => ({ ...x, ...p }));
  const [problem, setProblem] = useProblem();
  // A start kept in "Waiting to send" (no signal): this screen then shows it, with Stop pump.
  const [waited, setWaited] = useState(false);

  // A typed worker kept on the phone for more than a day is dropped.
  const { setValue } = draft;
  const typedAt = d.worker?.kind === "new" ? d.workerTypedAt : null;
  useEffect(() => {
    if (typedAt !== null && Date.now() - Date.parse(typedAt) > WORKER_DRAFT_MS) {
      setValue((x) => ({ ...x, worker: null, workerTypedAt: null }));
    }
  }, [typedAt, setValue]);

  const type = types.find((t) => t.code === d.type) ?? null;
  const blank = type?.purpose === "blank";
  const needsWorker = type?.purpose === "personal" || type?.purpose === "excursion";
  const needsSize = type?.purpose === "clearance" && d.workArea.trim() !== "" && sizes[d.workArea.trim()] === undefined;
  const screens: Screen[] = ["type", ...(needsWorker ? (["worker"] as const) : []), "where", ...(needsSize ? (["size"] as const) : []), ...(blank ? [] : (["pump"] as const)), "start"];
  // A restored draft can point at a step that no longer applies (the size was
  // recorded meanwhile, or the type is now a blank): use the next step that does.
  const ORDER: Screen[] = ["type", "worker", "where", "size", "pump", "start"];
  const current = screens.includes(d.screen) ? d.screen : (screens.find((x) => ORDER.indexOf(x) > ORDER.indexOf(d.screen)) ?? "start");
  const at = screens.indexOf(current);
  const go = (s: Screen) => {
    setProblem(null);
    set({ screen: s });
  };

  function next() {
    setProblem(null);
    if (current === "type") {
      if (!type) return setProblem("Tap the type of sample.");
      if (!d.method) return setProblem("Tap PCM or TEM.");
    }
    if (current === "worker") {
      if (!d.worker) return setProblem("Tap the worker, or New worker.");
      if (d.worker.kind === "new") {
        const name = readWorkerName(d.worker.name);
        if (!name.ok) return setProblem(name.problem);
        const last4 = readLast4(d.worker.last4);
        if (!last4.ok) return setProblem(last4.problem);
      }
    }
    if (current === "where") {
      const area = checkShortText(d.workArea, "the work area");
      if (!area.ok) return setProblem(area.problem);
      const where = checkShortText(d.location, "where the sample is");
      if (!where.ok) return setProblem(where.problem);
    }
    if (current === "size") {
      const size = readSquareFeet(d.squareFeet);
      if (!size.ok) return setProblem(size.problem);
    }
    if (current === "pump") {
      const flow = readFlow(d.flow);
      if (!flow.ok) return setProblem(flow.problem);
    }
    go(screens[at + 1]);
  }

  async function start() {
    setProblem(null);
    // A typed worker dropped from the phone after a day: back to the worker step.
    if (needsWorker && !d.worker) {
      set({ screen: "worker" });
      return setProblem("Pick the worker again, or add them as a new worker.");
    }
    const enteredLater = enteredLaterFrom(d.later, "Enter the time the pump started.", "Say why the start time is entered later.");
    if (enteredLater && "problem" in enteredLater) return setProblem(enteredLater.problem);
    // The tap is the start time: kept, so a retry after a failed save doesn't move it.
    const tappedAt = d.tappedAt ?? new Date().toISOString();
    if (!d.tappedAt) set({ tappedAt });
    if (needsSize) {
      const ok = await save.run({ type: "set-clearance-area", areaId: d.areaId, visitId, workArea: d.workArea, squareFeet: d.squareFeet });
      if (!ok) return;
    }
    const ok = await save.run({
      type: "start-sample",
      sampleId: d.sampleId,
      visitId,
      workArea: d.workArea,
      sampleType: d.type ?? "",
      method: d.method ?? "PCM",
      location: d.location,
      flowPre: blank ? null : d.flow,
      calibratedAt: blank ? null : d.calibratedAt,
      tappedAt,
      enteredLater: blank ? null : enteredLater,
      utcOffsetMinutes: -new Date().getTimezoneOffset(),
      worker: needsWorker ? d.worker : null,
    });
    if (ok === "saved") done();
    if (ok === "waiting") {
      draft.clear();
      setWaited(true);
    }
  }

  function done() {
    draft.clear();
    router.push(visitHref);
    router.refresh();
  }

  const busy = save.state.status === "saving";
  const failed = save.state.status === "failed";
  const typeWorker = (p: Partial<{ name: string; last4: string }>) => {
    const w = d.worker?.kind === "new" ? d.worker : { kind: "new" as const, workerId: crypto.randomUUID(), name: "", last4: "" };
    // A changed name or last 4 is a different worker: a new id, so a worker
    // saved by an earlier failed try is never reused for other details.
    const changed = (p.name !== undefined && p.name !== w.name) || (p.last4 !== undefined && p.last4 !== w.last4);
    set({ worker: { ...w, ...p, ...(changed ? { workerId: crypto.randomUUID() } : {}) }, workerTypedAt: d.workerTypedAt ?? new Date().toISOString() });
  };
  const picked = d.worker?.kind === "existing" ? workers.find((w) => w.id === d.worker?.workerId) : undefined;
  const labels: Record<Screen, string> = { type: "Type", worker: "Worker", where: "Where", size: "Containment size", pump: "Pump", start: blank ? "Save" : "Start pump" };

  if (waited) {
    return (
      <FieldPage back={{ href: visitHref, label: "Today's visit" }} title="Start a sample">
        <WaitingPanel />
        <WaitingSamples firmId={firmId} visitId={visitId} />
        <BottomBar>
          <Link href={visitHref} className={`${styles.secondary} ${f.buttonLink}`}>
            Back to today&apos;s visit
          </Link>
        </BottomBar>
      </FieldPage>
    );
  }

  return (
    <FieldPage back={{ href: visitHref, label: "Today's visit" }} title="Start a sample" step={{ n: at + 1, of: screens.length, label: labels[current] }}>
      {draft.restored && <Flag kind="info">Back where you left off.</Flag>}

      {current === "type" && (
        <section className={`${styles.card} ${styles.stack}`}>
          <span className={styles.label}>Type of sample</span>
          <div className={styles.stack} role="group" aria-label="Type of sample">
            {types.map((t) => (
              <button key={t.code} type="button" aria-pressed={d.type === t.code} onClick={() => set({ type: t.code })} className={styles.choice} style={{ textAlign: "left" }}>
                <strong>{t.code}</strong> · {t.label}
              </button>
            ))}
          </div>
          <span className={styles.label}>Analysis</span>
          <div className={f.pair} role="group" aria-label="Analysis">
            {METHODS.map((m) => (
              <button key={m} type="button" aria-pressed={d.method === m} onClick={() => set({ method: m })} className={styles.choice}>
                {m}
              </button>
            ))}
          </div>
        </section>
      )}

      {current === "worker" && (
        <WorkerStep workers={workers} worker={d.worker} onPick={(workerId) => set({ worker: { kind: "existing", workerId }, workerTypedAt: null })} onType={typeWorker} />
      )}

      {current === "where" && (
        <section className={`${styles.card} ${styles.stack}`}>
          <span className={styles.label}>Work area</span>
          {workAreas.length > 0 && (
            <div className={styles.stack} role="group" aria-label="Work area">
              {workAreas.map((w) => (
                <button key={w} type="button" aria-pressed={d.workArea === w} onClick={() => set({ workArea: w })} className={styles.choice} style={{ textAlign: "left" }}>
                  {w}
                </button>
              ))}
            </div>
          )}
          {workAreas.length === 0 && (
            <input aria-label="Work area" value={d.workArea} onChange={(e) => set({ workArea: e.target.value })} maxLength={200} placeholder="e.g. Basement bedroom" className={styles.input} />
          )}
          <label htmlFor="loc" className={styles.label}>
            Where is the sample?
          </label>
          <input id="loc" value={d.location} onChange={(e) => set({ location: e.target.value })} maxLength={200} placeholder="e.g. Decon entrance" className={styles.input} />
        </section>
      )}

      {current === "size" && (
        <section className={`${styles.card} ${styles.stack}`}>
          <label htmlFor="sf" className={styles.label}>
            Containment size of {d.workArea} (square feet)
          </label>
          <input id="sf" value={d.squareFeet} onChange={(e) => set({ squareFeet: e.target.value })} inputMode="numeric" placeholder="e.g. 1,500" className={styles.input} />
          <p className={styles.muted}>Asked once per work area.</p>
        </section>
      )}

      {current === "pump" && (
        <PumpStep flow={d.flow} calibratedAt={d.calibratedAt} onFlow={(v) => set({ flow: v })} onCalibrated={(at) => set({ calibratedAt: at })} />
      )}

      {current === "start" && (
        <StartSummary
          typeLine={`${type?.code ?? ""} · ${type?.label ?? ""} · ${d.method ?? ""}`}
          workerLine={needsWorker ? (picked ? workerLabel(picked) : "New worker") : null}
          place={`${d.workArea} · ${d.location}`}
          flow={blank ? null : d.flow}
          calibrated={d.calibratedAt !== null}
          later={d.later}
          onLater={(v) => set({ later: v })}
          disabled={busy || failed}
        />
      )}

      <FixProblem problem={problem} />

      <BottomBar>
        {failed ? (
          <SaveStatus message={save.state.status === "failed" ? save.state.message : ""} onRetry={() => void start()} onEdit={save.reset} />
        ) : current === "start" ? (
          <button type="button" onClick={() => void start()} disabled={busy} className={styles.primary}>
            {busy ? "Saving…" : blank ? "Save field blank" : d.later.earlier ? "Save start time" : "Start pump now"}
          </button>
        ) : (
          <button type="button" onClick={next} className={styles.primary}>
            Next
          </button>
        )}
        {at > 0 && !busy && (
          <button type="button" onClick={() => go(screens[at - 1])} className={styles.secondary}>
            Back
          </button>
        )}
      </BottomBar>
    </FieldPage>
  );
}
