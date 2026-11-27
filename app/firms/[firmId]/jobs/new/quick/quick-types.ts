// What the quick job screen sends when the office taps "Create job". Plain
// data, shared by the screen and its server action. Everything is text, as typed.

export type QuickRowInput = {
  material: string;
  location: string;
  workArea: string;
  quantity: string;
  unit: string;
};

export type QuickSubmission = {
  line: string;
  job: { jobType: string; clientName: string; jobNumber: string; address: string; state: string };
  rows: QuickRowInput[];
  /** A firm member's id, or "" for "assign later". */
  assignUserId: string;
};

export type QuickResult = { jobId: string } | { error: string };
