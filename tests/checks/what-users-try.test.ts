// "What users will try": odd input a tech types or taps on a real phone.
// Every case must end in a clear answer or a plain-words problem, never a
// crash, a silent default or a guessed value. List: docs/launch/edge-case-tests.md.
import { describe, expect, it } from "vitest";
import { clockToMinutes, minutesBetween } from "@/lib/calc/time";
import { sameAsSaved } from "@/lib/db/field-save-shared";
import { totalHoursOnSite } from "@/lib/calc/hours";
import { averageFlow, sampleVolumeLitres } from "@/lib/calc/volume";
import { checkFlowDrift } from "@/lib/checks/flow-drift";
import { checkPressure, readTypedManometer } from "@/lib/checks/pressure";
import { readQuantity } from "@/lib/checks/quantity";
import { readFlow, readSquareFeet } from "@/lib/checks/samples";
import { readFibers, readFields } from "@/lib/checks/counts";
import { readMinimum, readMinimums } from "@/lib/checks/minimums";
import { readLast4, readWorkerName } from "@/lib/checks/worker";
import { sampleRun } from "@/lib/calc/sample-run";
import { type ListRow, scopeFlag, scopeStatus, whatTheListSays } from "@/lib/checks/scope";
import { checkShortText } from "@/lib/checks/short-text";
import { checkDetails, readAmount } from "@/lib/checks/visit-details";
import { checkLaterTime, checkTapTime } from "@/lib/checks/tap-time";
import { readOneLine } from "@/lib/extract/one-line";
import { cleanPhoto, HEIC_PROBLEM } from "@/lib/checks/photo-file";

describe("manometer: odd things typed into the box", () => {
  it("reads a value with spaces around it", () => {
    expect(readTypedManometer("  -0.022  ")).toEqual({ ok: true, reading: -0.022, looksPositive: false });
  });

  it("refuses a comma as the decimal point instead of guessing", () => {
    expect(readTypedManometer("-0,022").ok).toBe(false);
  });

  it("refuses units typed into the box", () => {
    expect(readTypedManometer("-0.022 in").ok).toBe(false);
    expect(readTypedManometer("-0.022\"").ok).toBe(false);
  });

  it("refuses a double minus, a pasted typographic minus and emoji", () => {
    expect(readTypedManometer("--0.022").ok).toBe(false);
    expect(readTypedManometer("−0.022").ok).toBe(false); // − pasted from a document
    expect(readTypedManometer("-0.022 👍").ok).toBe(false);
  });

  it("reads zero as a reading that fails, not as 'no manometer'", () => {
    const typed = readTypedManometer("0");
    expect(typed).toEqual({ ok: true, reading: 0, looksPositive: false });
    expect(checkPressure({ reading: 0 }).status).toBe("fail");
  });

  it("refuses a huge number", () => {
    expect(readTypedManometer("-25").ok).toBe(false);
    expect(readTypedManometer("100000").ok).toBe(false);
  });
});

describe("pump flows and volumes: zero, negative, huge, not a number", () => {
  it("refuses a zero or negative flow", () => {
    expect(() => averageFlow(0, 4)).toThrow();
    expect(() => averageFlow(4, -3)).toThrow();
  });

  it("refuses a flow that isn't a number", () => {
    expect(() => averageFlow(Number.NaN, 4)).toThrow();
    expect(() => averageFlow(4, Number.POSITIVE_INFINITY)).toThrow();
  });

  it("refuses zero, negative or part minutes", () => {
    expect(() => sampleVolumeLitres(0, 3.5)).toThrow();
    expect(() => sampleVolumeLitres(-280, 5.5)).toThrow();
    expect(() => sampleVolumeLitres(280.5, 5.5)).toThrow();
  });

  it("calculates wrong typed minutes as typed, so the times check can flag it", () => {
    // Test job B's sheet typed 80 minutes for 11:10 to 12:36 (really 86).
    // The volume function doesn't guess; the minutes-vs-times check catches it.
    expect(sampleVolumeLitres(80, 15)).toBe(1200);
    expect(minutesBetween("11:10", "12:36")).toBe(86);
  });

  it("refuses a flow change limit that isn't a fraction", () => {
    expect(() => checkFlowDrift(4, 3, 5)).toThrow(); // 5 instead of 0.05
    expect(() => checkFlowDrift(4, 3, 0)).toThrow();
  });
});

describe("clock times and hours", () => {
  it("refuses times typed without a leading zero, with am/pm or past 23:59", () => {
    expect(() => clockToMinutes("6:20")).toThrow();
    expect(() => clockToMinutes("06:20 pm")).toThrow();
    expect(() => clockToMinutes("24:00")).toThrow();
    expect(() => clockToMinutes("")).toThrow();
  });

  it("refuses a visit that crosses midnight instead of guessing", () => {
    expect(() => totalHoursOnSite("22:00", "02:00", 0)).toThrow();
  });

  it("refuses a negative or part-minute lunch", () => {
    expect(() => totalHoursOnSite("06:00", "14:30", -30)).toThrow();
    expect(() => totalHoursOnSite("06:00", "14:30", 30.5)).toThrow();
  });

  it("refuses check-out before check-in", () => {
    expect(() => totalHoursOnSite("14:30", "06:00", 30)).toThrow();
  });
});

describe("tap times from a phone with a wrong clock", () => {
  const now = Date.parse("2026-11-12T15:00:00Z");
  const checkedIn = Date.parse("2026-11-12T11:00:00Z");

  it("refuses a phone clock a day ahead", () => {
    expect(checkTapTime("2026-11-13T15:00:00Z", now)).toEqual({ problem: "future" });
  });

  it("refuses an empty or garbled time", () => {
    expect(checkTapTime("", now)).toEqual({ problem: "bad-time" });
    expect(checkLaterTime("6:20am", now, checkedIn)).toEqual({ problem: "bad-time" });
  });

  it("refuses 'this happened earlier' with a time before check-in", () => {
    expect(checkLaterTime("2026-11-12T10:59:00Z", now, checkedIn)).toEqual({ problem: "before-check-in" });
  });
});

describe("today's scope: quantities typed on site", () => {
  it("reads commas as thousands separators, and spaces around the number", () => {
    expect(readQuantity("1,360", "each")).toEqual({ ok: true, quantity: 1360, unit: "each" });
    expect(readQuantity("12,500.25", "SF")).toEqual({ ok: true, quantity: 12500.25, unit: "SF" });
    expect(readQuantity("  820  ", "SF")).toEqual({ ok: true, quantity: 820, unit: "SF" });
  });

  it("refuses a comma that could be a decimal point instead of guessing (820,5: 820.5 or 8205?)", () => {
    expect(readQuantity("820,5", "SF").ok).toBe(false);
    expect(readQuantity("1,36", "SF").ok).toBe(false);
    expect(readQuantity("1,3600", "SF").ok).toBe(false);
  });

  it("refuses units typed into the box, and says to tap the unit", () => {
    expect(readQuantity("820 SF", "SF")).toEqual({ ok: false, problem: "Type only the number; tap SF, LF or each for the unit." });
    expect(readQuantity("820sf", "").ok).toBe(false);
    expect(readQuantity("315 LF", null).ok).toBe(false);
  });

  it("refuses zero and negative quantities", () => {
    expect(readQuantity("0", "SF").ok).toBe(false);
    expect(readQuantity("0.00", "SF").ok).toBe(false);
    expect(readQuantity("-5", "SF")).toEqual({ ok: false, problem: "The quantity must be a number above 0." });
  });

  it("refuses odd numbers: 3 decimals, a leading or trailing point, exponents, emoji, full-width digits", () => {
    for (const typed of ["820.555", ".5", "820.", "1e3", "820 👍", "８２０"]) {
      expect(readQuantity(typed, "SF").ok).toBe(false);
    }
  });

  it("refuses a typo-sized quantity over 1,000,000", () => {
    expect(readQuantity("2,000,000", "SF").ok).toBe(false);
    expect(readQuantity("1,000,000", "SF").ok).toBe(true);
  });

  it("never guesses a missing unit or number", () => {
    expect(readQuantity("820", null).ok).toBe(false);
    expect(readQuantity("", "SF").ok).toBe(false);
    expect(readQuantity("", "")).toEqual({ ok: true, quantity: null, unit: null });
  });
});

describe("today's scope: words typed on site (material, where, approved by)", () => {
  it("refuses an answer of only spaces", () => {
    expect(checkShortText("   ", "where it is")).toEqual({ ok: false, problem: "Enter where it is." });
    expect(checkShortText(undefined, "who approved it").ok).toBe(false);
  });

  it("keeps odd characters and emoji exactly as typed (only trims the ends)", () => {
    expect(checkShortText("  Suite #210 / Ste. 260 — café 👷 ", "where it is")).toEqual({ ok: true, value: "Suite #210 / Ste. 260 — café 👷" });
    expect(checkShortText('12" x 12" VFT', "the material")).toEqual({ ok: true, value: '12" x 12" VFT' });
  });

  it("allows 200 characters and refuses 201 (an emoji counts as one)", () => {
    expect(checkShortText("a".repeat(200), "the material").ok).toBe(true);
    expect(checkShortText("a".repeat(201), "the material").ok).toBe(false);
    expect(checkShortText("👷".repeat(200), "the material").ok).toBe(true);
  });
});

describe("today's scope: odd ways to type where something is", () => {
  const row = (id: string, locations: string, workArea: string | null = "4th floor"): ListRow => ({
    id,
    workArea,
    material: "Floor Mastic - Black",
    locations,
    quantity: 820,
    unit: "SF",
    source: "inspection_report",
    sourceDetail: null,
    confirmed: true,
  });
  const rows = [row("210", "below carpet in Suite 210"), row("101", "below carpet in Suite 101")];
  const at = (typed: string) => whatTheListSays("floor tile", typed, rows, "4th floor").atLocation.map((r) => r.id);

  it("finds the suite however it's written", () => {
    expect(at("Suite #210")).toEqual(["210"]);
    expect(at("Ste. 210")).toEqual(["210"]);
    expect(at("suites 210/260")).toEqual(["210"]);
  });

  it("never matches part of a number (Suite 1 isn't Suite 101; 2100 isn't 210)", () => {
    expect(at("Suite 1")).toEqual([]);
    expect(at("Suite 2100")).toEqual([]);
  });

  it("odd characters or emoji as the place: nothing matched, still flagged, no crash", () => {
    const status = scopeStatus({ materialId: null, typedMaterial: "tile", typedLocation: "👷 ???" }, rows, "4th floor");
    expect(status.kind).toBe("not-on-list");
    expect(scopeFlag(status, "4th floor", null)?.level).toBe("review");
  });

  it("a work area typed with different case and spaces still counts as the same area", () => {
    const status = scopeStatus({ materialId: "210", typedMaterial: null, typedLocation: null }, rows, "  4TH Floor ");
    expect(status.kind).toBe("on-list");
  });
});

describe("quick job: odd ways people type", () => {
  it("lowercase state after a comma or before a ZIP is read; a lone lowercase word isn't a state", () => {
    expect(readOneLine("stucco, 100 test street, laurel, md").state).toBe("MD");
    expect(readOneLine("stucco, 100 test street md 20707").state).toBe("MD");
    // "ok" here is a word, not Oklahoma.
    expect(readOneLine("100 Test Street to remove stucco ok").state).toBeNull();
  });

  it("a quantity that could mean two things is not read, and says why", () => {
    const j = readOneLine("820,5 SF floor tile in Suite 210, 100 Test Street MD");
    expect(j.rows[0]).toMatchObject({ material: "Floor tile", quantity: null, unit: null });
    expect(j.rows[0].notes[0]).toContain("820,5");
  });

  it("reads quantity units written out", () => {
    const rows = readOneLine("stucco 300 sq ft on exterior wall and caulking 45 linear feet at doors, 100 Test Street MD").rows;
    expect(rows.map((r) => [r.material, r.quantity, r.unit, r.location])).toEqual([
      ["Stucco", 300, "SF", "exterior wall"],
      ["Caulk", 45, "LF", "doors"],
    ]);
  });

  it("a suite in the scope isn't mistaken for the street address", () => {
    const j = readOneLine("floor mastic below carpet in Suite 260, 12 Sample Ct, Herndon VA");
    expect(j.address).toBe("12 Sample Ct, Herndon, VA");
    expect(j.rows[0]).toMatchObject({ material: "Floor mastic", location: "carpet in Suite 260" });
  });

  it("extra spaces, emoji and a very long line don't break it", () => {
    const j = readOneLine(`   stucco   on   exterior  wall 👷 ,  100 Test Street MD ${"x".repeat(900)}`);
    expect(j.line.length).toBeLessThanOrEqual(500);
    expect(j.rows[0].material).toBe("Stucco");
    expect(j.state).toBe("MD");
  });
});

describe("end of day: visit details typed on site", () => {
  const ok = { address: "1 Test St", from: "06:00", to: "14:30", lunch: 30, mileage: "42", expenses: "none" };

  it("refuses a visit that crosses midnight, a 'to' before 'from', and empty times", () => {
    expect(checkDetails({ ...ok, from: "22:00", to: "02:00" }).ok).toBe(false);
    expect(checkDetails({ ...ok, from: "14:30", to: "14:30" }).ok).toBe(false);
    expect(checkDetails({ ...ok, from: "" })).toEqual({ ok: false, problem: "Enter the on-site times." });
  });

  it("refuses a lunch as long as the day, or part minutes", () => {
    expect(checkDetails({ ...ok, from: "06:00", to: "06:30", lunch: 30 }).ok).toBe(false);
    expect(checkDetails({ ...ok, lunch: 30.5 }).ok).toBe(false);
    expect(checkDetails({ ...ok, lunch: -10 }).ok).toBe(false);
  });

  it("mileage: commas as thousands, one decimal; no units, negatives or huge values", () => {
    const miles = (t: string) => readAmount(t, "mileage", { decimals: 1, max: 2000 });
    expect(miles("1,250")).toEqual({ ok: true, value: 1250 });
    expect(miles("12.5")).toEqual({ ok: true, value: 12.5 });
    expect(miles("None")).toEqual({ ok: true, value: 0 });
    expect(miles("12 mi")).toEqual({ ok: false, problem: "Type only the number for the mileage." });
    expect(miles("-3").ok).toBe(false);
    expect(miles("12,5").ok).toBe(false);
    expect(miles("5000").ok).toBe(false);
  });

  it("expenses: a leading $ is fine; 3 decimals, words and emoji are not", () => {
    const money = (t: string) => readAmount(t, "expenses", { decimals: 2, max: 10000, money: true });
    expect(money("$45.20")).toEqual({ ok: true, value: 45.2 });
    expect(money("$ 1,200")).toEqual({ ok: true, value: 1200 });
    expect(money("45.205").ok).toBe(false);
    expect(money("forty").ok).toBe(false);
    expect(money("45 💵").ok).toBe(false);
  });

  it("an address of only spaces is refused; a long one is capped", () => {
    expect(checkDetails({ ...ok, address: "   " }).ok).toBe(false);
    expect(checkDetails({ ...ok, address: "a".repeat(201) }).ok).toBe(false);
  });
});

describe("air samples: odd things typed or tapped on site", () => {
  it("pump flow: units, commas, spaces, emoji and huge numbers get a plain answer, never a guess", () => {
    expect(readFlow(" 12.0 ")).toEqual({ ok: true, lpm: 12 });
    expect(readFlow("12,0")).toEqual({ ok: false, problem: "Use a dot for decimals (12.0)." });
    for (const bad of ["12 LPM", "12.0.0", "1e1", "👷", "00", "99.999", "9999", "Infinity", "NaN"]) {
      expect(readFlow(bad).ok, bad).toBe(false);
    }
  });

  it("containment size: '1,500', '1500 sf' and '5200 SF' are read; '1.5k', 'approx 200' are refused", () => {
    expect(readSquareFeet("1500 sf")).toEqual({ ok: true, squareFeet: 1500 });
    for (const bad of ["1.5k", "approx 200", "200-300", "1,5000", "👷"]) expect(readSquareFeet(bad).ok, bad).toBe(false);
  });

  it("a pump stopped after midnight isn't guessed: the minutes can't be worked out, so it's refused", () => {
    expect(() =>
      sampleRun({ startedAt: "2026-11-25T04:30:00Z", stoppedAt: "2026-11-25T05:30:00Z", utcOffsetMinutes: -300, flowPreLpm: 10, flowPostLpm: 10 }),
    ).toThrow(/before start/);
  });

  it("start and stop in the same minute: 0 minutes is refused, never a 0 L volume", () => {
    expect(() =>
      sampleRun({ startedAt: "2026-11-25T16:00:05Z", stoppedAt: "2026-11-25T16:00:50Z", utcOffsetMinutes: -300, flowPreLpm: 10, flowPostLpm: 10 }),
    ).toThrow();
  });
});

describe("fiber counts: odd things typed", () => {
  it("fibers: comma decimals, thirds, units, emoji and blank get a plain answer; 0 is a real count", () => {
    expect(readFibers("0")).toEqual({ ok: true, fibers: 0 });
    expect(readFibers("8,5")).toEqual({ ok: false, problem: "Use a dot for decimals (8.5)." });
    for (const bad of ["", "  ", "8.3", "8.25", "8 fibers", "½", "-2", "👷", "1e2", "NaN", "99999"]) {
      expect(readFibers(bad).ok, bad).toBe(false);
    }
  });

  it("fields: 0, part fields, '100 fields' and huge numbers are refused", () => {
    for (const bad of ["0", "99.5", "100 fields", "", "10000", "-100"]) expect(readFields(bad).ok, bad).toBe(false);
  });
});

describe("sampling minimums: odd things typed", () => {
  it("a minimum typed on site: part samples, negative, over 20, words, emoji, blank, a number sent instead of text", () => {
    expect(readMinimum("0")).toEqual({ ok: true, minimum: 0 });
    for (const bad of ["2.5", "-1", "21", "two", "👷", "", "  ", "1e1", "02x"]) expect(readMinimum(bad).ok, bad).toBe(false);
    expect(readMinimum(3).ok).toBe(false);
  });

  it("the admin form: a blank box or a 0-sample clearance is refused, never filled in", () => {
    const typed = { prepBackground: "2", abatementArea: "2", clearanceUnder1500: "2", clearanceUnder5000: "3", clearance5000Up: "4", excursionPerPersonal: "1" };
    expect(readMinimums({ ...typed, abatementArea: " " }).ok).toBe(false);
    expect(readMinimums({ ...typed, clearance5000Up: "0" }).ok).toBe(false);
  });
});

describe("personal-sample workers: odd things typed", () => {
  it("SSN last 4: a full SSN pasted, dashes, spaces, letters, emoji, 3 or 5 digits", () => {
    for (const bad of ["123-45-6789", "123456789", "12345", "042", "04 27", "O427", "👷", "١٢٣٤"]) expect(readLast4(bad).ok, bad).toBe(false);
    expect(readLast4("0427").ok).toBe(true);
  });

  it("name: only a first name, numbers, emoji, 101 characters", () => {
    for (const bad of ["Jordan", "J0rdan Example", "Jordan 👷", `${"A".repeat(60)} ${"B".repeat(41)}`]) expect(readWorkerName(bad).ok, bad).toBe(false);
  });
});

describe("photos: odd files a tech picks", () => {
  const enc = (t: string) => new TextEncoder().encode(t);
  it("a PDF or text file renamed .jpg is refused in plain words", () => {
    expect(cleanPhoto(enc("%PDF-1.7 not a photo"))).toEqual({ ok: false, problem: "Only photos (JPEG or PNG) can be added." });
    expect(cleanPhoto(new Uint8Array())).toEqual({ ok: false, problem: "Only photos (JPEG or PNG) can be added." });
  });
  it("an iPhone HEIC that wasn't converted is refused with what to do", () => {
    const heic = new Uint8Array([0, 0, 0, 0x18, ...enc("ftypheic"), 0, 0, 0, 0]);
    expect(cleanPhoto(heic)).toEqual({ ok: false, problem: HEIC_PROBLEM });
  });
  it("a JPEG cut off mid-download is refused, never half-saved", () => {
    expect(cleanPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]))).toMatchObject({ ok: false });
  });
});

// Code review 2026-12-14: a retry after a lost reply counts as saved only if it's the same entry.
describe("a retry after a lost reply, with an edit in between", () => {
  it("the same entry counts as saved; a changed one doesn't (the change is never silently dropped)", () => {
    expect(sameAsSaved({ body: "Crew on site.", entered_later: false, later_reason: null }, { body: " Crew on site. ", entered_later: false, later_reason: "" })).toBe(true);
    expect(sameAsSaved({ body: "Crew on site." }, { body: "Crew of 3 on site." })).toBe(false);
    expect(sameAsSaved({ manometer_reading: "-0.025", worker_count: 3 }, { manometer_reading: "-0.025", worker_count: "3" })).toBe(true);
    expect(sameAsSaved({ manometer_reading: "-0.025" }, { manometer_reading: "-0.022" })).toBe(false);
    // Typed differently, the same number: still the same entry.
    expect(sameAsSaved({ manometer_reading: "0.025" }, { manometer_reading: "+0.025" })).toBe(true);
    expect(sameAsSaved({ flow_pre_lpm: 10 }, { flow_pre_lpm: "10." })).toBe(true);
  });
});
