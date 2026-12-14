import { describe, expect, it } from "vitest";
import { checkSentence, editedSentences, numbersIn, splitSentences } from "@/lib/checks/report-sentences";

// Records from Test job F's day (invented names): id → its date, time and text.
const records = new Map([
  ["D1-4.6", "October 29, 2026 1541 Manometer -0.012 in. w.c.: does not meet -0.020 in. w.c."],
  ["D1-4.2", "October 29, 2026 1541 Crew of 3 workers, licensed."],
  ["D1-6.1", "October 29, 2026 1548 Re-check, Master bedroom closet: cause: Exhaust hose off. Fixed: Reattached."],
  ["D1-6.2", "October 29, 2026 1548 Manometer -0.025 in. w.c.: passes."],
  ["D1-3.1", "October 29, 2026 1505 Started sample 102926-02 (BG, PCM), Master bedroom closet. Pump at 10.0 LPM."],
]);

describe("numbers in a sentence", () => {
  it("reads numbers as written, spelled-out numbers and clock times too", () => {
    expect(numbersIn("A crew of three licensed workers")).toEqual(["3"]);
    expect(numbersIn("at 15:05 and 1,200 L")).toEqual(["1505", "1200"]);
    expect(numbersIn("Manometer -0.012 in. w.c.")).toEqual(["-0.012"]);
    expect(numbersIn("sample 102926-02")).toEqual(["102926", "02"]);
    expect(numbersIn("one negative air machine")).toEqual(["1"]);
    // Code review (2026-12-13): ordinary words are not numbers.
    expect(numbersIn("No one entered; one of the workers left after a one-hour break, a hundred feet away.")).toEqual([]);
  });
});

describe("the sentence check", () => {
  it("passes a sentence whose numbers are all in the records it names", () => {
    expect(checkSentence({ text: "The manometer read -0.012 in. w.c., which did not meet -0.020 in. w.c.", sources: ["D1-4.6"] }, records)).toEqual([]);
    expect(checkSentence({ text: "At 1541 the IH recorded a crew of three licensed workers.", sources: ["D1-4.2"] }, records)).toEqual([]);
    expect(checkSentence({ text: "On re-check at 15:48 the hose was reattached.", sources: ["D1-6.1"] }, records)).toEqual([]);
  });

  it("flags a number that isn't in the records the sentence names", () => {
    const p = checkSentence({ text: "The manometer then read -0.030 in. w.c.", sources: ["D1-6.2"] }, records);
    expect(p).toEqual(["The number -0.030 isn't in the records this sentence came from."]);
  });

  it("a number from another record doesn't count: it must be in the records named", () => {
    expect(checkSentence({ text: "The re-check passed at -0.012 in. w.c.", sources: ["D1-6.2"] }, records)).toHaveLength(1);
  });

  it("flags a spelled-out number that isn't recorded (four workers, the log says 3)", () => {
    expect(checkSentence({ text: "A crew of four workers was present.", sources: ["D1-4.2"] }, records)).toEqual(["The number 4 isn't in the records this sentence came from."]);
  });

  it("flags a sentence with no source, and a source that doesn't exist", () => {
    expect(checkSentence({ text: "Work went well.", sources: [] }, records)).toEqual(["This sentence doesn't name the record it came from."]);
    expect(checkSentence({ text: "Work stopped.", sources: ["D9-1.1"] }, records)).toEqual(["It names a record that doesn't exist (D9-1.1)."]);
  });

  it("a person's sentence may use any number in the job's records, never a new one", () => {
    expect(checkSentence({ text: "Sample 102926-02 ran at 10.0 LPM from 1505.", sources: null }, records)).toEqual([]);
    expect(checkSentence({ text: "The crew of 5 finished at 1700.", sources: null }, records)).toEqual([
      "The numbers 5, 1700 aren't in any record of this job. Add a note to the visit first, or remove them.",
    ]);
  });
});

describe("a person's edit", () => {
  it("splits into sentences without breaking at in. w.c.", () => {
    expect(splitSentences("The manometer read -0.012 in. w.c., which failed. Work stopped.\n\nThe hose was reattached.")).toEqual([
      "The manometer read -0.012 in. w.c., which failed.",
      "Work stopped.",
      "The hose was reattached.",
    ]);
  });

  it("keeps Claude's sources for unchanged sentences; a changed sentence becomes the person's", () => {
    const before = [
      { text: "The manometer read -0.012 in. w.c.", sources: ["D1-4.6"] },
      { text: "Workers used half-mask respirators.", sources: ["D1-2.5"] },
    ];
    expect(editedSentences("The manometer read -0.012 in. w.c.  The supervisor reported half-mask respirators.", before)).toEqual([
      { text: "The manometer read -0.012 in. w.c.", sources: ["D1-4.6"] },
      { text: "The supervisor reported half-mask respirators.", sources: null },
    ]);
  });
});
