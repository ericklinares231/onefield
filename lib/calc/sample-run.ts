// A pumped sample's run, worked out from the tapped start and stop and the
// pre/post flows: clock times, minutes, average flow, litres, and the working
// shown to the tech ("10:00 → 11:00 = 60 min × 12.0 LPM = 720 L"). Minutes
// come from the phone's local clock times, like the paper sheet.
import { localClock } from "@/lib/checks/visit-details";
import { checkFlowDrift, type FlowDriftResult } from "@/lib/checks/flow-drift";
import { minutesBetween } from "./time";
import { averageFlow, sampleVolumeLitres } from "./volume";

/** The pilot firm's pre/post flow change limit (5%). Becomes a firm setting with the minimums step. */
export const FLOW_DRIFT_LIMIT = 0.05;

export type SampleRunInput = {
  startedAt: string;
  stoppedAt: string;
  utcOffsetMinutes: number;
  flowPreLpm: number;
  flowPostLpm: number;
};

export type SampleRun = {
  startClock: string;
  stopClock: string;
  minutes: number;
  averageLpm: number;
  litres: number;
  drift: FlowDriftResult;
  /** "Flow changed 25% (4.0 to 3.0 LPM), over the 5% limit." when flagged (printed on the data sheet: plain "to", the PDF font has no arrow). */
  driftNote: string | null;
  /** How it was worked out, for the tech and the reviewer. */
  working: string;
};

const lpm = (n: number) => n.toFixed(1);
const litresText = (n: number) => `${Number(n.toFixed(1)).toLocaleString("en-US")} L`;

export function sampleRun(s: SampleRunInput): SampleRun {
  const startClock = localClock(s.startedAt, s.utcOffsetMinutes);
  const stopClock = localClock(s.stoppedAt, s.utcOffsetMinutes);
  const minutes = minutesBetween(startClock, stopClock);
  const averageLpm = averageFlow(s.flowPreLpm, s.flowPostLpm);
  const litres = sampleVolumeLitres(minutes, averageLpm);
  const flow = s.flowPreLpm === s.flowPostLpm ? `${lpm(averageLpm)} LPM` : `${lpm(averageLpm)} LPM (average of ${lpm(s.flowPreLpm)} and ${lpm(s.flowPostLpm)})`;
  const drift = checkFlowDrift(s.flowPreLpm, s.flowPostLpm, FLOW_DRIFT_LIMIT);
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  return {
    startClock,
    stopClock,
    minutes,
    averageLpm,
    litres,
    drift,
    driftNote: drift.flagged
      ? `Flow changed ${pct(drift.change)} (${lpm(s.flowPreLpm)} to ${lpm(s.flowPostLpm)} LPM), over the ${pct(FLOW_DRIFT_LIMIT)} limit.`
      : null,
    working: `${startClock} → ${stopClock} = ${minutes} min × ${flow} = ${litresText(litres)}`,
  };
}
