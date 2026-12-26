// The Daily Log as it prints, in the pilot firm's layout ("Asbestos Monitoring
// Project Daily Log": Date, Client, Project, Work Location, Industrial
// Hygienist; a Time | Notes table, times like "1500"). Built only from what was
// recorded on the visit, in time order: arrival, each briefing, today's scope,
// each pre-work inspection (bullets only from items the tech tapped), each
// re-check, each sample started and stopped, every note word for word, and
// departure. Anything entered later says so. Nothing is invented or reworded
// here (AI rewording comes later and may change only the wording). Lunch,
// hours, mileage and expenses stay in the app, not on the log (owner,
// 2026-12-12). Pure. The visit record page keeps its own review timeline with
// flags for the reviewer; this is the plain printed log. Anything the log needs
// that's missing (a full name, a pump stop, a material row) is a problem to
// fix, never a blank or a guess.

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
  /** What must be fixed before the log can be made; empty when it's complete. */
  problems: string[];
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
  /** The IH's full name from their profile; null when it has none. */
  ih: string | null;
  /** On site from / to ("HH:MM", the visit's own time), as confirmed in the visit details. */
  onSite: { from: string; to: string };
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

/** XML 1.0 forbids these; a pasted note can carry them and would make the Word file unreadable. */
const ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
/** Removes the characters a Word file can't hold. */
export const printable = (text: string) => text.replace(ILLEGAL, "");
/** A typed text as printed lines: its own line breaks kept. */
export const printedLines = (text: string) => printable(text).split(/\r?\n/);

/** A flow as recorded (2.25 stays 2.25; 10 prints 10.0). */
const flow = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export function buildDailyLog(input: DailyLogInput): DailyLog {
  const tz = input.utcOffsetMinutes;
  const problems: string[] = [];
  const rows: Omit<DailyLogRow, "time">[] = [];
  const add = (at: string, lines: string[]) => rows.push({ at, lines });
  const later = (enteredLater: boolean, reason: string | null, what: string) => {
    if (!enteredLater) return [];
    if (!reason?.trim()) problems.push(`${what} was entered later with no reason.`);
    return [`(Entered later: ${reason ?? ""})`];
  };
  const areaOf = (briefingId: string) => {
    const area = input.setups.find((s) => s.briefing.id === briefingId)?.briefing.workArea;
    if (!area) problems.push("A scope has no briefing for its work area on this visit.");
    return area ?? "";
  };
  const ih = input.ih ?? "";
  if (!input.ih) problems.push("The technician hasn't added their full name yet (Your name, on their home screen), so the log can't name the Industrial Hygienist.");

  for (const { briefing, inspection } of input.setups) {
    const a = briefing.answers;
    add(briefing.at, [
      `Supervisor briefing, ${briefing.workArea}:`,
      ...BRIEFING_GROUPS.map((g) => `${GROUP_LABEL[g]}: ${describeGroup(a, g)}.`),
      ...later(briefing.enteredLater, briefing.laterReason, "A briefing"),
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
      if (!inspection.workAuthorized && !inspection.notAuthorizedReason?.trim()) problems.push(`The pre-work inspection in ${briefing.workArea} has no reason work wasn't authorized.`);
      add(inspection.at, [
        `Pre-work inspection, ${briefing.workArea}:`,
        ...(crew ? [crew] : []),
        ...(bullets.length ? ["The IH observed the following:", ...bullets.map((b) => `• ${b.text}`)] : []),
        ...manometer,
        inspection.workAuthorized ? "Work authorized to start." : (inspection.notAuthorizedReason ?? ""),
        ...later(inspection.enteredLater, inspection.laterReason, "A pre-work inspection"),
      ]);
      for (const r of inspection.rechecks) {
        const p = r.reading === null ? null : checkPressure({ reading: r.reading });
        add(r.at, [
          `Re-check, ${briefing.workArea}: cause: ${r.cause}. Fixed: ${r.fix}.`,
          ...(p && p.status !== "no-manometer" ? [`Manometer ${formatReading(p.reading)}: ${p.status === "pass" ? "passes" : "still fails"}.`] : []),
          r.workAuthorized ? "Work authorized." : "Work still stopped.",
          ...later(r.enteredLater, r.laterReason, "A re-check"),
        ]);
      }
    }
  }

  for (const scope of input.scopes) {
    const area = areaOf(scope.briefingId);
    const times = [...new Set([scope.at, ...scope.items.map((i) => i.at)])];
    for (const at of times) {
      const first = at === scope.at;
      // Items saved together share a time: by id, so the content (and its hash) never depends on query order.
      const items = scope.items.filter((i) => i.at === at).sort((a, b) => a.id.localeCompare(b.id));
      const itemLines = items.map((item) => {
        const status = scopeStatus(
          item.materialId
            ? { materialId: item.materialId, typedMaterial: null, typedLocation: null }
            : { materialId: null, typedMaterial: item.typedMaterial ?? "", typedLocation: item.typedLocation ?? "" },
          input.materials,
          area,
        );
        if (status.kind === "missing") problems.push(`A material picked for today's scope in ${area} is no longer on the job's material list. Check the list with the office.`);
        const name = "row" in status ? describeRow(status.row) : status.kind === "missing" ? "" : `${item.typedMaterial} · ${item.typedLocation}`;
        return `• ${name}: ${describeRemoval(item.removalMethod, item.removalOther)}`;
      });
      add(at, [
        `${first ? "Today's scope" : "Added to today's scope"}, ${area}:`,
        ...(first && scope.noRemoval ? ["No removal today (prep / setup only)."] : []),
        ...itemLines,
        ...(first ? later(scope.enteredLater, scope.laterReason, "Today's scope") : items.flatMap((i) => later(i.enteredLater, i.laterReason, "A scope item"))),
      ]);
    }
    for (const c of scope.changes) {
      add(c.at, [
        `Scope change, ${area}: ${c.material} (${c.location}), approved by ${c.approvedBy}, ${c.basis}.${c.basisNote ? ` ${c.basisNote}` : ""}`,
        ...later(c.enteredLater, c.laterReason, "A scope change"),
      ]);
    }
  }

  for (const s of input.samples) {
    if (s.purpose === "blank") continue; // field blanks have no pump times; they're on the data sheet
    const what = `sample ${s.code} (${s.sampleType}, ${s.method})`;
    if (!s.startedAt) {
      problems.push(`Sample ${s.code} has no start recorded.`);
      continue;
    }
    add(s.startedAt, [
      `Started ${what}, ${s.workArea}: ${s.location}.${s.flowPreLpm !== null ? ` Pump at ${flow(s.flowPreLpm)} LPM.` : ""}`,
      ...later(s.startEnteredLater, s.startReason, `Sample ${s.code}'s start`),
    ]);
    if (!s.stoppedAt) {
      problems.push(`Sample ${s.code} has no stop recorded. Record the pump stop first.`);
      continue;
    }
    add(s.stoppedAt, [
      `Stopped ${what}.${s.flowPostLpm !== null ? ` Pump at ${flow(s.flowPostLpm)} LPM.` : ""}`,
      ...later(s.stopEnteredLater, s.stopReason, `Sample ${s.code}'s stop`),
    ]);
  }

  for (const l of input.lines) add(l.at, [...printedLines(l.body), ...later(l.enteredLater, l.laterReason, "A log entry")]);

  // Arrival and departure: the on-site times confirmed in the visit details, first and last.
  const tapIn = logTime(input.visit.checkedInAt, tz);
  const arrived = [`${ih} arrived on site.`];
  if (input.onSite.from.replace(":", "") !== tapIn) arrived.push(`(Arrival time corrected in the visit details; the check-in tap said ${tapIn}.)`);
  const left = [`${ih} left the site.`];
  if (!input.visit.checkedOutAt) problems.push("The visit isn't checked out yet.");
  else {
    const tapOut = logTime(input.visit.checkedOutAt, tz);
    if (input.onSite.to.replace(":", "") !== tapOut) left.push(`(Departure time corrected in the visit details; the check-out tap said ${tapOut}.)`);
  }
  left.push(...later(input.visit.checkoutEnteredLater, input.visit.checkoutReason, "The check-out"));

  const workAreas = [
    ...new Set([...input.setups.map((s) => s.briefing.workArea), ...input.samples.map((s) => s.workArea)].map((a) => a.trim()).filter(Boolean)),
  ];
  if (workAreas.length === 0) problems.push("No work area was recorded on this visit (no briefing or sample).");

  // By time; rows at the same time by their words, so the order (and the sign-off hash) never depends on query order.
  const middle = rows
    .map((r) => ({ ...r, key: r.lines.join("\n") }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map(({ at, lines }) => ({ at, time: logTime(at, tz), lines }));
  return {
    problems,
    title: "Asbestos Monitoring Project Daily Log",
    header: [
      ["Date", logDate(input.reportDate)],
      ["Client", input.clientName],
      ["Project", input.address],
      ["Work Location", workAreas.join("; ")],
      ["Industrial Hygienist", ih],
    ],
    rows: [
      { at: input.visit.checkedInAt, time: input.onSite.from.replace(":", ""), lines: arrived },
      ...middle,
      { at: input.visit.checkedOutAt ?? input.visit.checkedInAt, time: input.onSite.to.replace(":", ""), lines: left },
    ],
  };
}
