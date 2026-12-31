// Shared test data: Test job F's daily log input (see the comment below).
import type { DailyLogInput } from "@/lib/reports/daily-log";
import type { MorningSetup } from "@/lib/db/morning-setup";
import type { AirSample } from "@/lib/db/samples";

// Test job F's real times (Oct 29, 2026, Maryland, EDT = UTC-4), invented names
// and address. Arrived 15:00; background sample 15:05-15:41 at 10.0 LPM; area
// samples 15:50-17:50 and 15:52-17:51; clearance 18:05-19:25 at 15.0 LPM.
export const EDT = -240;
export const t = (hhmm: string) => `2026-10-29T${String(Number(hhmm.slice(0, 2)) + 4).padStart(2, "0")}:${hhmm.slice(3)}:00.000Z`;

export const briefing = {
  id: "b1",
  jobId: "j1",
  visitId: "v1",
  workArea: "Master bedroom closet",
  at: t("15:02"),
  savedAt: t("15:02"),
  enteredLater: false,
  laterReason: null,
  carriedFrom: null,
  answers: {
    supervisorName: "Supervisor One",
    containment: "full",
    decon: "three_stage",
    deconOther: null,
    negativeAirCount: 1,
    exhaust: "exterior",
    exhaustOther: null,
    respirator: "half_mask_hepa",
    fullBodySuits: true,
    personalSamplesRequested: false,
  },
} as unknown as MorningSetup["briefing"];

export const setup: MorningSetup = {
  briefing,
  previous: null,
  work: null,
  inspection: {
    id: "i1",
    briefingId: "b1",
    at: t("15:41"),
    savedAt: t("15:41"),
    enteredLater: false,
    laterReason: null,
    manometer: { reading: -0.012 },
    workAuthorized: false,
    notAuthorizedReason: "Work stopped: manometer -0.012 in. w.c. does not meet -0.020 in. w.c.",
    crew: { licensed: true, workers: 3 },
    items: [
      { item: "containment_built", result: "ok", note: null },
      { item: "signage", result: "problem", note: "No sign on the decon entrance" },
    ],
    rechecks: [
      {
        id: "r1",
        at: t("15:48"),
        savedAt: t("15:48"),
        enteredLater: false,
        laterReason: null,
        cause: "Exhaust hose off",
        fix: "Reattached",
        reading: -0.025,
        workAuthorized: true,
      },
    ],
  },
};

export const sample = (over: Partial<AirSample>): AirSample => ({
  id: "s",
  code: "102926-03",
  workArea: "Master bedroom closet",
  sampleType: "BG",
  purpose: "background",
  method: "PCM",
  location: "Center of master bedroom closet",
  utcOffsetMinutes: EDT,
  flowPreLpm: 10,
  calibratedAt: t("15:04"),
  startedAt: t("15:05"),
  startEnteredLater: false,
  startReason: null,
  stoppedAt: t("15:41"),
  flowPostLpm: 10,
  stopEnteredLater: false,
  stopReason: null,
  workerId: null,
  ...over,
});

export const input: DailyLogInput = {
  clientName: "Abatement Contractor (test)",
  address: "1 Test Street, Test City, MD",
  reportDate: "2026-10-29",
  utcOffsetMinutes: EDT,
  ih: "IH One",
  onSite: { from: "15:00", to: "19:30" },
  visit: { checkedInAt: t("15:00"), checkedOutAt: t("19:30"), checkoutEnteredLater: false, checkoutReason: null },
  setups: [setup],
  scopes: [],
  materials: [],
  samples: [
    sample({ id: "s3" }),
    sample({ id: "s1", code: "102926-01", sampleType: "FB", purpose: "blank", startedAt: null, stoppedAt: null, flowPreLpm: null, flowPostLpm: null }),
    sample({ id: "s6", code: "102926-06", sampleType: "FC", purpose: "clearance", location: "West of decon entrance", flowPreLpm: 15, flowPostLpm: 15, startedAt: t("18:05"), stoppedAt: t("19:25") }),
  ],
  lines: [
    { id: "l1", at: t("17:00"), savedAt: t("17:00"), body: "Crew removing ceiling drywall.  Wet methods in use.", enteredLater: false, laterReason: null, spoken: false },
    { id: "l2", at: t("18:00"), savedAt: t("18:40"), body: "Final visual: passed.", enteredLater: true, laterReason: "Forgot to log it", spoken: false },
  ],
};
