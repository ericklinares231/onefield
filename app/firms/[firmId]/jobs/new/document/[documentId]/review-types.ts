// What the review screen sends back when the office taps "Create job".
// Plain data, shared by the screen and its server action.

export type ReviewJobFields = {
  jobType: string;
  clientName: string;
  jobNumber: string;
  address: string;
  state: string;
};

/** One material row as edited on screen. Everything is text, as typed. */
export type ReviewRowInput = {
  /** Which row the document rules produced (fixes the page it came from). */
  index: number;
  keep: boolean;
  workArea: string;
  material: string;
  asbestosContent: string;
  category: string;
  condition: string;
  locations: string;
  quantity: string;
  unit: string;
};

export type ReviewSubmission = { job: ReviewJobFields; rows: ReviewRowInput[] };

export type ReviewResult = { jobId: string } | { error: string };
