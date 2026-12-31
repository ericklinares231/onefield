import { describe, expect, it } from "vitest";
import { addHeard, stillSpoken } from "@/lib/checks/spoken-text";

describe("adding what the phone heard to a note", () => {
  it("fills an empty box with the words, trimmed", () => {
    expect(addHeard("", "  Met the abatement supervisor  ")).toBe("Met the abatement supervisor");
  });
  it("adds after what was typed, with one space", () => {
    expect(addHeard("Arrived.", "Manometer reads minus 0.022")).toBe("Arrived. Manometer reads minus 0.022");
    expect(addHeard("Arrived. ", "Started work")).toBe("Arrived. Started work");
  });
  it("keeps the words exactly as heard: no fixing, no capitals added", () => {
    expect(addHeard("", "did the daily visual inspection manometer minus 0.022")).toBe("did the daily visual inspection manometer minus 0.022");
  });
  it("hearing nothing changes nothing", () => {
    expect(addHeard("Typed note", "   ")).toBe("Typed note");
  });
});

describe("when a note counts as spoken", () => {
  it("spoken words, then edits by hand: still spoken", () => {
    expect(stillSpoken(true, "Met the supervisor, fixed a word")).toBe(true);
  });
  it("box emptied after speaking: typed from scratch, not spoken", () => {
    expect(stillSpoken(true, "   ")).toBe(false);
  });
  it("typed only: not spoken", () => {
    expect(stillSpoken(false, "Typed note")).toBe(false);
  });
});
