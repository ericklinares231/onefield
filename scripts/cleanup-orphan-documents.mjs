// Finds uploaded PDFs in the "job-documents" storage bucket that no job
// document record points to (e.g. an upload whose reading step failed), and
// deletes them only when the owner says yes to each one.
//
// Run from the project folder. It asks for the Supabase secret key (Supabase →
// Project Settings → API Keys → secret key); the key is never saved or shown.
//   node --env-file=.env.local scripts/cleanup-orphan-documents.mjs            (list only)
//   node --env-file=.env.local scripts/cleanup-orphan-documents.mjs --delete   (asks before each delete)
//
// Stored records are never touched: only files with no record at all. Files
// uploaded in the last 24 hours are skipped: the app saves a document's record
// only after reading its pages (a few minutes for a scanned report).

import { createInterface } from "node:readline/promises";
import { stdin, stdout, argv, exit } from "node:process";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "job-documents";
const MIN_AGE_MS = 24 * 60 * 60 * 1000;
const doDelete = argv.includes("--delete");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!url) {
  console.error("NEXT_PUBLIC_SUPABASE_URL is missing. Run with: node --env-file=.env.local scripts/cleanup-orphan-documents.mjs");
  exit(1);
}

const rl = createInterface({ input: stdin, output: stdout, terminal: true });

/** Asks for the secret key without showing what's typed. */
async function askSecret(question) {
  stdout.write(question);
  const origWrite = rl.output.write.bind(rl.output);
  rl.output.write = (s) => (s.includes("\n") ? origWrite(s) : true);
  const answer = await rl.question("");
  rl.output.write = origWrite;
  stdout.write("\n");
  return answer.trim();
}

const key = await askSecret("Supabase secret key (not shown, not saved): ");
if (!key.startsWith("sb_secret_")) {
  console.error("That doesn't look like a secret key (it starts with sb_secret_). Nothing was done.");
  rl.close();
  exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

/** Every file path in the bucket: "<firm id>/<file>.pdf". */
async function listFiles() {
  const paths = [];
  const { data: folders, error } = await supabase.storage.from(BUCKET).list("", { limit: 1000 });
  if (error) throw new Error(`Could not list the bucket: ${error.message}`);
  for (const folder of folders) {
    if (folder.id) continue; // a file at the top level; the app never makes these
    for (let offset = 0; ; offset += 1000) {
      const { data, error: e } = await supabase.storage.from(BUCKET).list(folder.name, { limit: 1000, offset });
      if (e) throw new Error(`Could not list ${folder.name}: ${e.message}`);
      for (const f of data) if (f.id) paths.push({ path: `${folder.name}/${f.name}`, size: f.metadata?.size, created: f.created_at });
      if (data.length < 1000) break;
    }
  }
  return paths;
}

/** Every storage path a job document record points to. */
async function recordedPaths() {
  const set = new Set();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("job_documents").select("storage_path").range(from, from + 999);
    if (error) throw new Error(`Could not read job documents: ${error.message}`);
    for (const r of data) set.add(r.storage_path);
    if (data.length < 1000) break;
  }
  return set;
}

try {
  const [files, recorded] = await Promise.all([listFiles(), recordedPaths()]);
  const now = Date.now();
  const noRecord = files.filter((f) => !recorded.has(f.path));
  const tooNew = noRecord.filter((f) => !f.created || now - new Date(f.created).getTime() < MIN_AGE_MS);
  const orphans = noRecord.filter((f) => !tooNew.includes(f));
  console.log(`${files.length} stored files, ${recorded.size} job document records, ${orphans.length} files with no record.`);
  if (tooNew.length > 0) {
    console.log(`${tooNew.length} more with no record were uploaded in the last 24 hours (or have no upload time) and are skipped: they may still be being read.`);
  }
  for (const f of orphans) {
    const kb = f.size ? `${Math.round(f.size / 1024)} KB` : "size unknown";
    console.log(`  ${f.path}  (${kb}, uploaded ${f.created ?? "unknown"})`);
  }
  if (!doDelete || orphans.length === 0) {
    if (orphans.length > 0) console.log("List only. To delete, run again with --delete; you'll be asked about each file.");
  } else {
    for (const f of orphans) {
      const answer = await rl.question(`Delete ${f.path}? This can't be undone. Type yes to delete: `);
      if (answer.trim().toLowerCase() !== "yes") {
        console.log("  Kept.");
        continue;
      }
      const { error } = await supabase.storage.from(BUCKET).remove([f.path]);
      console.log(error ? `  Not deleted: ${error.message}` : "  Deleted.");
    }
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  rl.close();
}
