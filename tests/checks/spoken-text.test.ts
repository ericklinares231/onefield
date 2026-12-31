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
  const said = "met the abatement supervisor at the front door";
  it("the spoken words are in the note: spoken", () => {
    expect(stillSpoken([said], `Arrived. ${said}`)).toBe(true);
  });
  it("one word fixed by hand: still spoken", () => {
    expect(stillSpoken([said], "met the abatement supervisor at the side door")).toBe(true);
    expect(stillSpoken([said], "Met the abatement supervisor at the front door")).toBe(true);
  });
  it("the spoken words deleted, the typed ones kept: typed", () => {
    expect(stillSpoken([said], "Arrived.")).toBe(false);
  });
  it("box emptied after speaking: typed", () => {
    expect(stillSpoken([said], "   ")).toBe(false);
  });
  it("a short phrase counts only while it's all there", () => {
    expect(stillSpoken(["work stopped"], "Note: work stopped")).toBe(true);
    expect(stillSpoken(["work stopped"], "Note: work")).toBe(false);
  });
  it("typed only: not spoken", () => {
    expect(stillSpoken([], "Typed note")).toBe(false);
  });
});
