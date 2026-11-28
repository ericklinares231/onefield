import { describe, expect, it } from "vitest";
import { findJobFields } from "@/lib/extract/job-fields";
import type { PageText } from "@/lib/extract/text";
import scanned from "../fixtures/test-job-a-inspection-ocr.json";

const page = (text: string): PageText[] => [{ page: 1, text, method: "text" }];

describe("job details from a document's first page", () => {
  it("reads a two-line address from the Test job A report and turns the state into its code", () => {
    const pages = (scanned as string[]).map((text, i) => ({ page: i + 1, text, method: "ocr" as const }));
    const f = findJobFields(pages);
    expect(f.address?.value).toBe("100 Test Street, Springfield, VA 22150");
    expect(f.state?.value).toBe("VA");
    expect(f.jobType?.value).toBe("asbestos_monitoring");
  });

  it("reads a one-line address without a comma after the street", () => {
    const f = findJobFields(page("Project Monitoring\n5 Sample Pl. Laurel, MD 20707\n"));
    expect(f.address?.value).toBe("5 Sample Pl., Laurel, MD 20707");
    expect(f.state?.value).toBe("MD");
  });

  it("reads a one-line address with a unit and no commas", () => {
    const f = findJobFields(page("Initial Mold Assessment Report\n12 Example Square Unit 3B Herndon VA 20170"));
    expect(f.address?.value).toBe("12 Example Square Unit 3B, Herndon, VA 20170");
    expect(f.jobType?.value).toBe("mold_assessment");
  });

  it("leaves everything empty when the page doesn't show it", () => {
    const f = findJobFields(page("Meeting notes\nCall the client back on Monday."));
    expect(f).toEqual({ address: null, state: null, jobType: null });
  });

  it("does not guess a state it doesn't recognise", () => {
    const f = findJobFields(page("1 Test Street, Springfield, Narnia 12345"));
    expect(f.address).toBeNull();
    expect(f.state).toBeNull();
  });
});

describe("job type from a document's title (same rule as quick job)", () => {
  it("an asbestos final clearance document takes the VA or MD type from its address", () => {
    const f = findJobFields(page("Asbestos Final Clearance Air Sampling\n100 Test Street\nSpringfield, VA 22150"));
    expect(f.jobType?.value).toBe("asbestos_clearance_va");
  });

  it("a clearance document with no VA/MD address: the office picks", () => {
    expect(findJobFields(page("Asbestos Final Clearance Air Sampling")).jobType).toBeNull();
  });
});
