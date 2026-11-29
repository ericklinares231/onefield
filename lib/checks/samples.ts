// Air sample checks: reading what the tech types (pump flow, containment
// size) and the flags a sample raises for the reviewer. Flags warn; they never
// stop the tech (only a reused sample ID is refused, by the database).

export type Purpose = "blank" | "background" | "area" | "inside" | "personal" | "excursion" | "clearance";
export type Method = "PCM" | "TEM";
export const METHODS: readonly Method[] = ["PCM", "TEM"];

const MAX_FLOW = 50;

/** A pump flow as typed: "12", "12.0", "13.5", "4.25" LPM. Never guessed, never 0. */
export function readFlow(typed: string): { ok: true; lpm: number } | { ok: false; problem: string } {
  const t = typed.trim();
  if (!t) return { ok: false, problem: "Enter the pump flow in LPM." };
  if (/^\d+,\d+$/.test(t)) return { ok: false, problem: `Use a dot for decimals (${t.replace(",", ".")}).` };
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return { ok: false, problem: "Enter the flow as a number of LPM, e.g. 12.0." };
  const lpm = Number(t);
  if (lpm <= 0) return { ok: false, problem: "A running pump's flow is more than 0 LPM." };
  if (lpm > MAX_FLOW) return { ok: false, problem: `${lpm} LPM is more than a sampling pump gives (${MAX_FLOW} max). Check the number.` };
  return { ok: true, lpm };
}

/** A containment size as typed: "150", "1,500", "5200" SF. Whole square feet. */
export function readSquareFeet(typed: string): { ok: true; squareFeet: number } | { ok: false; problem: string } {
  const t = typed.trim().replace(/\s*(sf|sq\.?\s*ft\.?|square feet)$/i, "");
  if (!t) return { ok: false, problem: "Enter the containment size in square feet." };
  if (!/^(\d{1,3}(,\d{3})*|\d+)$/.test(t)) return { ok: false, problem: "Enter the size as whole square feet, e.g. 1,500." };
  const squareFeet = Number(t.replace(/,/g, ""));
  if (squareFeet <= 0) return { ok: false, problem: "A containment is bigger than 0 SF." };
  if (squareFeet > 1_000_000) return { ok: false, problem: "That's more than 1,000,000 SF. Check the number." };
  return { ok: true, squareFeet };
}

/** A pumped sample with no stop yet (a field blank never runs). */
export function isRunning(s: { purpose: Purpose; stoppedAt: string | null }): boolean {
  return s.purpose !== "blank" && s.stoppedAt === null;
}

export type SampleFlag = { level: "review"; text: string };

export type SampleForFlags = {
  purpose: Purpose;
  calibratedAt: string | null;
  startedAt: string | null;
  startEnteredLater: boolean;
  startReason: string | null;
  stopEnteredLater: boolean;
  stopReason: string | null;
};

/** What the reviewer should look at for one sample (flow drift is reported with the run). */
export function sampleFlags(s: SampleForFlags): SampleFlag[] {
  const flags: SampleFlag[] = [];
  if (s.purpose !== "blank" && s.startedAt) {
    if (!s.calibratedAt) {
      flags.push({ level: "review", text: "No pump calibration recorded before this sample." });
    } else if (Date.parse(s.startedAt) < Date.parse(s.calibratedAt)) {
      flags.push({ level: "review", text: "The sample started before the pump was calibrated." });
    }
  }
  if (s.startEnteredLater) flags.push({ level: "review", text: `Start time entered later: ${s.startReason ?? ""}`.trim() });
  if (s.stopEnteredLater) flags.push({ level: "review", text: `Stop time entered later: ${s.stopReason ?? ""}`.trim() });
  return flags;
}

/**
 * Final clearance samples needed for a containment of this size. The pilot
 * firm's IH's defaults (Nov 28, 2026): under 1,500 SF 2; under 5,000 SF 3;
 * 5,000 SF and up 4. (Step 3 makes the minimums a firm setting.)
 */
export function clearanceMinimum(squareFeet: number): number {
  if (!Number.isInteger(squareFeet) || squareFeet <= 0) throw new Error(`Containment size must be whole square feet above 0 (got ${squareFeet})`);
  if (squareFeet < 1500) return 2;
  if (squareFeet < 5000) return 3;
  return 4;
}
