// Every column the retry checks read (lib/db/field-save-*.ts) exists in its table's
// migrations. A wrong name broke every re-check save once (2026-12-25 dry run): unit
// tests don't touch the database, so this reads the migration files.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dir = path.join(process.cwd(), "supabase/migrations");
const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => readFileSync(path.join(dir, f), "utf8")).join("\n");
const lib = path.join(process.cwd(), "lib/db");

/** Columns of a table: from its create table block and any "alter table … add column". */
function columns(table: string): Set<string> {
  const out = new Set<string>();
  const create = new RegExp(`create table public\\.${table} \\(([\\s\\S]*?)\\n\\);`, "m").exec(sql)?.[1] ?? "";
  for (const line of create.split("\n")) {
    const m = /^\s+([a-z_]+)\s/.exec(line);
    if (m) out.add(m[1]);
  }
  for (const m of sql.matchAll(new RegExp(`alter table public\\.${table}[\\s\\S]*?;`, "g"))) for (const c of m[0].matchAll(/add column ([a-z_]+)/g)) out.add(c[1]);
  return out;
}

describe("the retry checks read columns that exist", () => {
  const files = readdirSync(lib).filter((f) => f.startsWith("field-save-") && f.endsWith(".ts"));
  const reads = files.flatMap((f) => {
    const src = readFileSync(path.join(lib, f), "utf8");
    return [...src.matchAll(/\.from\("([a-z_]+)"\)\s*\.select\("([a-z_, ]+)"\)/g)].map((m) => ({ file: f, table: m[1], cols: m[2].split(",").map((c) => c.trim()) }));
  });
  it("finds the reads", () => expect(reads.length).toBeGreaterThan(5));
  for (const r of reads)
    it(`${r.file}: ${r.table} (${r.cols.join(", ")})`, () => {
      const have = columns(r.table);
      expect(r.cols.filter((c) => !have.has(c))).toEqual([]);
    });
});
