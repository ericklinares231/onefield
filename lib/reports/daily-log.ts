// The Daily Log as it prints, in the pilot firm's layout ("Asbestos Monitoring
// Project Daily Log": Date, Client, Project, Work Location, Industrial
// Hygienist; a Time | Notes table, times like "1500"). Built only from what was
// recorded on the visit, in time order: arrival, each briefing, today's scope,
// each pre-work inspection (bullets only from items the tech tapped), each
// re-check, each sample started and stopped, every note word for word, and
// departure. Anything entered later says so. Nothing is invented or reworded
// here (AI rewording comes later and may change only the wording). Lunch,
// hours, mileage and expenses stay in the app, not on the log (owner,
// 2026-12-12). Pure: the screen and the Word file both use these rows.

import { BRIEFING_GROUPS, describeGroup, GROUP_LABEL } from "@/lib/checks/briefing";
import { crewText } from "@/lib/checks/crew";
import { checkPressure, formatReading } from "@/lib/checks/pressure";
import { describeRow, type ListRow, scopeStatus } from "@/lib/checks/scope";
import { localClock } from "@/lib/checks/visit-details";
import { inspectionBullets } from "@/lib/checklists/pre-work";
import { describeRemoval } from "@/lib/checklists/removal-methods";
import type { MorningSetup } from "@/lib/db/morning-setup";
import type { AirSample } from "@/lib/db/samples";
import type { ScopeRecord } from "@/lib/db/visit-scope";
import type { LogLine } from "@/lib/db/visits";

export type DailyLogRow = { at: string; time: string; lines: string[] };

export type DailyLog = {
  title: string;
  /** Date, Client, Project, Work Location, Industrial Hygienist, in that order. */
  header: [label: string, value: string][];
  rows: DailyLogRow[];
};

export type DailyLogInput = {
  clientName: string;
  /** The address as the tech confirmed it in the visit details. */
  address: string;
  /** "YYYY-MM-DD", from the visit details. */
  reportDate: string;
  /** The phone's time zone at the visit (from the visit details). */
  utcOffsetMinutes: number;
  ih: string;
  visit: { checkedInAt: string; checkedOutAt: string | null; checkoutEnteredLater: boolean; checkoutReason: string | null };
  setups: MorningSetup[];
  scopes: ScopeRecord[];
  materials: ListRow[];
  samples: AirSample[];
  lines: LogLine[];
};

/** "Thursday October 29, 2026", as the firm writes it. */
export function logDate(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) throw new Error(`Report date must be YYYY-MM-DD (got ${ymd})`);
  const d = new Date(`${ymd}T12:00:00Z`);
  const weekday = d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const rest = d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  return `${weekday} ${rest}`;
}

/** "15:00" in the visit's time zone, written "1500" as on the firm's log. */
export const logTime = (iso: string, utcOffsetMinutes: number) => localClock(iso, utcOffsetMinutes).replace(":", "");

const later = (enteredLater: boolean, reason: string | null) => (enteredLater ? [`(Entered later: ${reason ?? "no reason given"})`] : []);

export function buildDailyLog(input: DailyLogInput): DailyLog {
  const tz = input.utcOffsetMinutes;
  const rows: Omit<DailyLogRow, "time">[] = [];
  const add = (at: string | null, lines: string[]) => {
    if (at) rows.push({ at, lines });
  };
  const areaOf = (briefingId: string) => input.setups.find((s) => s.briefing.id === briefingId)?.briefing.workArea ?? "";

  add(input.visit.checkedInAt, [`${input.ih} arrived on site.`]);

  for (const { briefing, inspection } of input.setups) {
    const a = briefing.answers;
    add(briefing.at, [
      `Supervisor briefing, ${briefing.workArea}:`,
      ...BRIEFING_GROUPS.map((g) => `${GROUP_LABEL[g]}: ${describeGroup(a, g)}.`),
      ...later(briefing.enteredLater, briefing.laterReason),
    ]);
    if (inspection) {
      const bullets = inspectionBullets(inspection.items, a, briefing.workArea);
      const crew = crewText(inspection.crew);
      const pressure = checkPressure(inspection.manometer);
      const manometer =
        a.containment === "none"
          ? []
          : pressure.status === "no-manometer"
            ? ["No manometer on site, so containment pressure could not be checked."]
            : [`Manometer ${formatReading(pressure.reading)}: ${pressure.status === "pass" ? "passes (-0.020 or more negative)." : "does not meet -0.020 in. w.c."}`];
      add(inspection.at, [
        `Pre-work inspection, ${briefing.workArea}:`,
        ...(crew ? [crew] : []),
        ...(bullets.length ? ["The IH observed the following:", ...bullets.map((b) => `• ${b.text}`)] : []),
        ...manometer,
        inspection.workAuthorized ? "Work authorized to start." : (inspection.notAuthorizedReason ?? "Work not authorized yet."),
        ...later(inspection.enteredLater, inspection.laterReason),
      ]);
      for (const r of inspection.rechecks) {
        const p = r.reading === null ? null : checkPressure({ reading: r.reading });
        add(r.at, [
          `Re-check, ${briefing.workArea}: cause: ${r.cause}. Fixed: ${r.fix}.`,
          ...(p && p.status !== "no-manometer" ? [`Manometer ${formatReading(p.reading)}: ${p.status === "pass" ? "passes" : "still fails"}.`] : []),
          r.workAuthorized ? "Work authorized." : "Work still stopped.",
          ...later(r.enteredLater, r.laterReason),
        ]);
      }
    }
  }

  for (const scope of input.scopes) {
    const area = areaOf(scope.briefingId);
    const times = [...new Set([scope.at, ...scope.items.map((i) => i.at)])];
    for (const at of times) {
      const first = at === scope.at;
      const items = scope.items.filter((i) => i.at === at);
      const itemLines = items.map((item) => {
        const status = scopeStatus(
          item.materialId
            ? { materialId: item.materialId, typedMaterial: null, typedLocation: null }
            : { materialId: null, typedMaterial: item.typedMaterial ?? "", typedLocation: item.typedLocation ?? "" },
          input.materials,
          area,
        );
        const name = "row" in status ? describeRow(status.row) : `${item.typedMaterial} · ${item.typedLocation}`;
        return `• ${name}: ${describeRemoval(item.removalMethod, item.removalOther)}`;
      });
      add(at, [
        `${first ? "Today's scope" : "Added to today's scope"}, ${area}:`,
        ...(first && scope.noRemoval ? ["No removal today (prep / setup only)."] : []),
        ...itemLines,
        ...(first ? later(scope.enteredLater, scope.laterReason) : items.flatMap((i) => later(i.enteredLater, i.laterReason))),
      ]);
    }
    for (const c of scope.changes) {
      add(c.at, [
        `Scope change, ${area}: ${c.material} (${c.location}), approved by ${c.approvedBy}, ${c.basis}.${c.basisNote ? ` ${c.basisNote}` : ""}`,
        ...later(c.enteredLater, c.laterReason),
      ]);
    }
  }

  for (const s of input.samples) {
    if (s.purpose === "blank") continue; // field blanks have no pump times; they're on the data sheet
    const what = `sample ${s.code} (${s.sampleType}, ${s.method})`;
    add(s.startedAt, [
      `Started ${what}, ${s.workArea}: ${s.location}.${s.flowPreLpm !== null ? ` Pump at ${s.flowPreLpm.toFixed(1)} LPM.` : ""}`,
      ...later(s.startEnteredLater, s.startReason),
    ]);
    add(s.stoppedAt, [
      `Stopped ${what}.${s.flowPostLpm !== null ? ` Pump at ${s.flowPostLpm.toFixed(1)} LPM.` : ""}`,
      ...later(s.stopEnteredLater, s.stopReason),
    ]);
  }

  for (const l of input.lines) add(l.at, [l.body, ...later(l.enteredLater, l.laterReason)]);

  add(input.visit.checkedOutAt, [`${input.ih} left the site.`, ...later(input.visit.checkoutEnteredLater, input.visit.checkoutReason)]);

  const workAreas = [...new Set(input.setups.map((s) => s.briefing.workArea))];
  return {
    title: "Asbestos Monitoring Project Daily Log",
    header: [
      ["Date", logDate(input.reportDate)],
      ["Client", input.clientName],
      ["Project", input.address],
      ["Work Location", workAreas.length ? workAreas.join("; ") : "Not recorded"],
      ["Industrial Hygienist", input.ih],
    ],
    // Arrival first and departure last; everything else by its own time (stable for ties).
    rows: rows
      .map((r, i) => ({ ...r, i }))
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.i - b.i)
      .map(({ at, lines }) => ({ at, time: logTime(at, tz), lines })),
  };
}
