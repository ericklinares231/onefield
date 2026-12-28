import { describe, expect, it } from "vitest";
import { crumbsFor } from "@/components/office-crumbs";

const names = {
  jobAddress: (id: string) => (id === "j1" ? "100 Example Way" : null),
  visitLabel: (id: string) => (id === "v1" ? "Dec 27 visit" : null),
};
const labels = (path: string) => crumbsFor(path, names).map((c) => c.label);

describe("crumbsFor", () => {
  it("the Dashboard", () => {
    expect(crumbsFor("/firms/f1", names)).toEqual([{ label: "Dashboard", href: null }]);
  });
  it("a visit's details: every part a link but the last", () => {
    expect(crumbsFor("/firms/f1/jobs/j1/visits/v1/details", names)).toEqual([
      { label: "Jobs", href: "/firms/f1/jobs" },
      { label: "100 Example Way", href: "/firms/f1/jobs/j1" },
      { label: "Dec 27 visit", href: "/firms/f1/jobs/j1/visits/v1" },
      { label: "Visit details", href: null },
    ]);
  });
  it("the final report and the new job page", () => {
    expect(labels("/firms/f1/jobs/j1/report")).toEqual(["Jobs", "100 Example Way", "Final report"]);
    expect(labels("/firms/f1/jobs/new")).toEqual(["Jobs", "New job"]);
  });
  it("a job not in the list yet shows no id; a visit not loaded yet says Visit", () => {
    expect(labels("/firms/f1/jobs/j9")).toEqual(["Jobs"]);
    expect(labels("/firms/f1/jobs/j1/visits/v9")).toEqual(["Jobs", "100 Example Way", "Visit"]);
  });
  it("opened from the Dashboard: the way back starts at the Dashboard (owner, 2026-12-26)", () => {
    expect(crumbsFor("/firms/f1/jobs/j1/visits/v1", names, true)).toEqual([
      { label: "Dashboard", href: "/firms/f1" },
      { label: "100 Example Way", href: "/firms/f1/jobs/j1" },
      { label: "Dec 27 visit", href: null },
    ]);
  });
  it("settings pages", () => {
    expect(labels("/firms/f1/minimums")).toEqual(["Sampling minimums"]);
    expect(labels("/firms/f1/team")).toEqual(["Team"]);
  });
  it("outside a firm: nothing", () => {
    expect(crumbsFor("/", names)).toEqual([]);
  });
});
