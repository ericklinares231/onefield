// Quick job: one typed line becomes a job draft. Only what is typed is used;
// anything not recognised stays null for the office to fill in.
import { describe, expect, it } from "vitest";
import { readOneLine } from "@/lib/extract/one-line";

describe("quick job: reading one typed line", () => {
  it("reads the owner's example: what, where, address", () => {
    const j = readOneLine("Remove stucco on exterior wall, 100 Test Street, Laurel MD 20707");
    expect(j).toMatchObject({
      jobType: "asbestos_monitoring",
      address: "100 Test Street, Laurel, MD 20707",
      state: "MD",
      clientName: null,
    });
    expect(j.rows).toEqual([
      { material: "Stucco", location: "exterior wall", workArea: "Exterior", quantity: null, unit: null, notes: [] },
    ]);
  });

  it("reads two materials, a typed quantity, the client and a spelled-out state", () => {
    const j = readOneLine(
      "floor tile and mastic in Suites 210/260 on the 4th floor and caulk 720 LF at windows, 12 Sample Ct, Herndon Virginia 20170 for Test Client",
    );
    expect(j.address).toBe("12 Sample Ct, Herndon, VA 20170");
    expect(j.state).toBe("VA");
    expect(j.clientName).toBe("Test Client");
    expect(j.rows.map((r) => [r.material, r.location, r.workArea, r.quantity, r.unit])).toEqual([
      ["Floor tile and mastic", "Suites 210/260 on the 4th floor", "4th floor", null, null],
      // Which floor the windows are on wasn't typed, so it isn't guessed.
      ["Caulk", "windows", null, 720, "LF"],
    ]);
  });

  it("a work area typed first covers the materials after it", () => {
    const j = readOneLine("4th floor: pipe insulation in the boiler room and 1,360 each glue dots, 12 Sample Ct MD");
    expect(j.rows.map((r) => [r.material, r.workArea, r.quantity, r.unit])).toEqual([
      ["Pipe insulation", "4th floor", null, null],
      ["Dot mastic", "4th floor", 1360, "each"],
    ]);
    expect(j.state).toBe("MD");
  });

  it("reads a mold job, with the place before the material", () => {
    const j = readOneLine("mold in basement bathroom drywall, 2249 Example Square Unit 12C, Reston, VA 20191");
    expect(j.jobType).toBe("mold_assessment");
    expect(j.address).toBe("2249 Example Square Unit 12C, Reston, VA 20191");
    expect(j.rows).toEqual([
      { material: "Drywall", location: "basement bathroom", workArea: "Basement", quantity: null, unit: null, notes: [] },
    ]);
  });

  it("leaves everything empty when nothing is recognised", () => {
    expect(readOneLine("check the building next week")).toEqual({
      line: "check the building next week",
      jobType: null,
      address: null,
      state: null,
      clientName: null,
      rows: [],
    });
  });

  it("asbestos final clearance takes the VA or MD type from the state typed", () => {
    expect(readOneLine("Asbestos final clearance, 100 Test Street, Laurel MD 20707").jobType).toBe("asbestos_clearance_md");
    expect(readOneLine("asbestos clearance air, 100 Test Street, Springfield VA 22150").jobType).toBe("asbestos_clearance_va");
  });

  it("clearance with no VA or MD state, or with no asbestos words: the office picks", () => {
    expect(readOneLine("asbestos final clearance, 100 Test Street").jobType).toBeNull();
    expect(readOneLine("asbestos final clearance, 100 Test Street, Washington DC 20001").jobType).toBeNull();
    expect(readOneLine("final clearance, 100 Test Street, Laurel MD 20707").jobType).toBeNull();
  });

  it("asbestos and mold words together: the office picks the job type", () => {
    expect(readOneLine("asbestos and mold survey, 100 Test Street MD").jobType).toBeNull();
  });

  it("a street with no state keeps the street and leaves the state for the office", () => {
    const j = readOneLine("stucco on the exterior, 100 Test Street");
    expect(j.address).toBe("100 Test Street");
    expect(j.state).toBeNull();
  });
});

// Odd ways people type a quick job line: tests/checks/what-users-try.test.ts.

describe("monitoring and clearance in the same line", () => {
  it("both words: the office picks, never a guess", () => {
    expect(readOneLine("asbestos abatement monitoring through final clearance, 1 Test St, Laurel MD 20707").jobType).toBeNull();
  });
});

describe("describing words stay with their own material (owner's report, 2026-12-25)", () => {
  it("'floor tile in Suite 301 and brown baseboard mastic in Suite 302': the color isn't put in the first location", () => {
    const r = readOneLine("123 Test St, Testville VA asbestos removal: floor tile in Suite 301 and brown baseboard mastic in Suite 302");
    expect(r.rows.map((x) => [x.material, x.location])).toEqual([
      ["Floor tile", "Suite 301"],
      ["Brown baseboard mastic", "Suite 302"],
    ]);
  });
  it("a tile size before the material stays with it", () => {
    const r = readOneLine("9 Example Ct, Testville MD asbestos: mastic in the kitchen, 9x9 floor tile in the hall");
    expect(r.rows.map((x) => [x.material, x.location])).toEqual([
      ["Mastic", "kitchen"],
      ["9x9 floor tile", "hall"],
    ]);
  });
  it("a comma after the color ends it: 'brown, mastic' isn't 'Brown, mastic'", () => {
    const r = readOneLine("9 Example Ct, Testville MD asbestos: floor tile in the hall and brown, mastic in the kitchen");
    expect(r.rows.map((x) => x.material)).toEqual(["Floor tile", "Mastic"]);
  });
  it("'kitchen and dining room' stays one location (not a describing word)", () => {
    const r = readOneLine("9 Example Ct, Testville MD asbestos: floor tile in the kitchen and dining room");
    expect(r.rows[0].location).toBe("kitchen and dining room");
  });
});
