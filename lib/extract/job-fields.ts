// Reads the job's address, state and type from the first page of a document.
// Only what is printed is used; anything not found is returned as null so the
// screen can say "not found in document" instead of guessing.

import type { JobType } from "@/lib/checks/job-setup";
import type { PageText } from "./text";
import { stateCode } from "./us-states";

export type Found<T> = { value: T; page: number } | null;

export type JobFields = {
  address: Found<string>;
  state: Found<string>;
  jobType: Found<JobType>;
};

const STREET = /^\d{1,6}\s+[A-Za-z0-9][A-Za-z0-9 .'#-]{2,60}$/;
const CITY_STATE_ZIP = /^([A-Za-z .'-]+),\s*([A-Za-z .]+?)\s+(\d{5})(?:-\d{4})?$/;
// Street, city, state and ZIP on one line, with or without commas:
// "5 Sample Pl. Laurel, MD 20707" or "12 Example Square Unit 3B Herndon VA 20170".
// The street ends at a street word (Pl., Square, Ave ...) plus an optional unit.
const SUFFIX =
  "(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Boulevard|Blvd|Lane|Ln|Court|Ct|Place|Pl|Way|Pike|Square|Sq|Terrace|Ter|Parkway|Pkwy|Highway|Hwy|Circle|Cir|Trail|Trl)\\.?";
const UNIT = "(?:\\s+(?:Unit|Apt\\.?|Suite|Ste\\.?|#)\\s*[A-Za-z0-9-]+)?";
const ONE_LINE = new RegExp(
  `^(\\d{1,6}\\s+[A-Za-z0-9 .'-]+?\\b${SUFFIX}${UNIT}),?\\s+([A-Za-z .'-]+?),?\\s+([A-Za-z]{2}\\.?|[A-Za-z]+(?: [A-Za-z]+)?)\\s+(\\d{5})(?:-\\d{4})?$`,
);

/** How many lines at the top of page 1 to look at (title block). */
const TOP_LINES = 15;

export function findJobFields(pages: PageText[]): JobFields {
  const first = pages[0];
  if (!first) return { address: null, state: null, jobType: null };
  const lines = first.text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, TOP_LINES);

  let address: Found<string> = null;
  let state: Found<string> = null;
  for (let i = 0; i < lines.length && !address; i++) {
    const one = ONE_LINE.exec(lines[i]);
    if (one) {
      const code = stateCode(one[3]);
      if (code) {
        address = { value: `${one[1].trim()}, ${one[2].trim()}, ${code} ${one[4]}`, page: first.page };
        state = { value: code, page: first.page };
      }
      continue;
    }
    if (STREET.test(lines[i]) && i + 1 < lines.length) {
      const city = CITY_STATE_ZIP.exec(lines[i + 1]);
      const code = city ? stateCode(city[2]) : null;
      if (city && code) {
        address = { value: `${lines[i]}, ${city[1].trim()}, ${code} ${city[3]}`, page: first.page };
        state = { value: code, page: first.page };
      }
    }
  }

  const title = lines.join(" ");
  const asbestos = /asbestos/i.test(title);
  const mold = /\bmold\b/i.test(title);
  let jobType: Found<JobType> = null;
  if (asbestos && !mold) jobType = { value: "asbestos_monitoring", page: first.page };
  if (mold && !asbestos) jobType = { value: "mold_assessment", page: first.page };

  return { address, state, jobType };
}
