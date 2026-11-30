// Works out the numbers for a PCM final clearance report from a JSON file of
// the day's data sheet, with the app's own tested calculations
// (lib/checks/final-clearance.ts). Used by the final-clearance skill.
//   node scripts/clearance-calc.mjs path/to/sheet.json
// Prints JSON: rows (minutes, litres, f/cc, result), passes, need/have, flags.
// Never writes anything.

import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// The app's files import "@/lib/..." and "./time" (no extension): resolve them like the app does.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) return next(pathToFileURL(path.join(root, `${specifier.slice(2)}.ts`)).href, context);
    if (specifier.startsWith(".") && !path.extname(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/clearance-calc.mjs sheet.json");
  process.exit(2);
}
const { finalClearance } = await import(pathToFileURL(path.join(root, "lib/checks/final-clearance.ts")).href);
try {
  console.log(JSON.stringify(finalClearance(JSON.parse(readFileSync(file, "utf8"))), null, 2));
} catch (e) {
  // A sheet the calculations refuse (a bad time, a flow of 0): say why, never guess.
  console.error(`Can't work this sheet out: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
