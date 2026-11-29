// Reads the list of asbestos-containing materials out of an uploaded
// inspection report or survey. Two layouts are understood:
// - the pilot firm's surveys: a table of confirmed ACMs plus a sample
//   inventory (materials-survey.ts);
// - reports written in paragraphs, one per material (materials-paragraphs.ts).
// The rules only copy what is printed; anything missing is left empty with a
// note for the reviewer.

import type { MaterialCategory } from "@/lib/checks/job-setup";
import type { MaterialUnit } from "@/lib/db/materials";
import { findParagraphMaterials } from "./materials-paragraphs";
import { findSurveyMaterials, isSurveyLayout } from "./materials-survey";
import type { PageText } from "./text";

/** One row for the material list, as read from the document. */
export type ExtractedRow = {
  material: string;
  asbestosContent: string | null;
  category: MaterialCategory | null;
  condition: string | null;
  locations: string | null;
  quantity: number | null;
  unit: MaterialUnit | null;
  /** Only filled in when the document names it (a floor, or a survey's area). */
  workArea: string | null;
  sourcePage: number;
  /** Things the reviewer should look at, in plain words. */
  notes: string[];
  /** A survey's sample number (e.g. "110326-07"), when the row comes from one. */
  sampleId?: string;
};

/** Reads every material in the document, with whichever layout it uses. */
export function findMaterials(pages: PageText[]): ExtractedRow[] {
  return isSurveyLayout(pages) ? findSurveyMaterials(pages) : findParagraphMaterials(pages);
}
