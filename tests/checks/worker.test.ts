import { describe, expect, it } from "vitest";
import { initialsOf, NEW_WORKER_LIMIT, newWorkerLimitProblem, normalizeWorkerName, readDeleteAfter, readLast4, readWorkerName, workerLabel } from "@/lib/checks/worker";

describe("SSN last 4", () => {
  it("exactly 4 digits", () => {
    expect(readLast4("0427")).toEqual({ ok: true, last4: "0427" });
    expect(readLast4(" 0427 ")).toEqual({ ok: true, last4: "0427" });
  });

  it("a full SSN is refused, in words that never repeat the digits", () => {
    for (const full of ["123456789", "123-45-6789", "123 45 6789", "12345"]) {
      const r = readLast4(full);
      expect(r.ok, full).toBe(false);
      expect(r.ok ? "" : r.problem).toBe("Only the last 4 digits. Never enter a full Social Security number.");
    }
  });

  it("blank, letters, 3 digits, a number instead of text: refused", () => {
    for (const bad of ["", "abcd", "042", "04-27", 427]) expect(readLast4(bad).ok, String(bad)).toBe(false);
  });
});

describe("worker name", () => {
  it("first and last name, accents, hyphens and apostrophes", () => {
    expect(readWorkerName("  Ann-Marie   O'Neil ")).toEqual({ ok: true, name: "Ann-Marie O'Neil" });
    expect(readWorkerName("José Núñez").ok).toBe(true);
  });

  it("an iPhone's curly apostrophe is read as a plain one", () => {
    expect(readWorkerName("D’Angelo O’Neil")).toEqual({ ok: true, name: "D'Angelo O'Neil" });
  });

  it("one word, digits (an SSN in the name box), symbols or blank: refused", () => {
    for (const bad of ["Jordan", "Jordan 0427", "Jordan <script>", "", "   "]) expect(readWorkerName(bad).ok, bad).toBe(false);
  });

  it("initials from the first and last word; matching ignores case, accents and punctuation", () => {
    expect(initialsOf("Juan de la Cruz")).toEqual({ ok: true, initials: "JC" });
    expect(initialsOf("Ann-Marie O'Neil")).toEqual({ ok: true, initials: "AO" });
    expect(initialsOf("José Núñez")).toEqual({ ok: true, initials: "JN" });
    expect(initialsOf("John Smith Jr.")).toEqual({ ok: true, initials: "JS" });
    expect(initialsOf("Robert Lee III")).toEqual({ ok: true, initials: "RL" });
    expect(initialsOf("Łukasz Nowak")).toEqual({ ok: true, initials: "LN" });
    expect(initialsOf("Øystein Ødegård")).toEqual({ ok: true, initials: "OO" });
    expect(normalizeWorkerName("  JOSÉ   Núñez ")).toBe("jose nunez");
    expect(workerLabel({ initials: "JC", number: 2 })).toBe("J.C. (worker 2)");
  });
});

describe("the firm's deletion schedule", () => {
  it("keep, or 1 to 120 months", () => {
    expect(readDeleteAfter("keep", "")).toEqual({ ok: true, months: null });
    expect(readDeleteAfter("months", "24")).toEqual({ ok: true, months: 24 });
    for (const bad of ["0", "121", "1.5", "", "two"]) expect(readDeleteAfter("months", bad).ok, bad).toBe(false);
    expect(readDeleteAfter(null, "24").ok).toBe(false);
  });
});

describe("new worker limit", () => {
  it("explains the limit in plain words when the database refuses a new worker", () => {
    expect(NEW_WORKER_LIMIT).toBe(10);
    expect(newWorkerLimitProblem("OF001")).toBe(
      "You've added 10 new workers on this job in the last 24 hours, the most allowed. Pick the worker from the list, or ask your office.",
    );
  });
  it("leaves every other database error to the usual retry message", () => {
    expect(newWorkerLimitProblem("23505")).toBeNull();
    expect(newWorkerLimitProblem(undefined)).toBeNull();
  });
});

describe("new worker limit matches the database", () => {
  it("uses the same number as migration 20261129000019", async () => {
    const { readFileSync } = await import("node:fs");
    const sql = readFileSync("supabase/migrations/20261129000019_worker_cap.sql", "utf8");
    expect(sql).toContain(`select count(*) >= ${NEW_WORKER_LIMIT} from public.job_workers`);
  });
});
