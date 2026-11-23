// What a field screen can ask to save, and what it gets back. Shared by the
// browser and the server. Every field save goes through saveFieldEntry
// (lib/db/field-save.ts); screens never save any other way, so offline sync
// can be added there later.

/** A time typed in afterwards instead of tapped live; always needs a reason. */
export type EnteredLater = { at: string; reason: string };

export type FieldSaveRequest =
  | { type: "check-in"; visitId: string; jobId: string; tappedAt: string }
  | { type: "add-note"; lineId: string; visitId: string; tappedAt: string; body: string; enteredLater: EnteredLater | null }
  | { type: "check-out"; visitId: string; tappedAt: string; enteredLater: EnteredLater | null };

/** A save that never reached the server, reported with the next one that does. */
export type FailedAttempt = {
  action: FieldSaveRequest["type"];
  jobId: string | null;
  visitId: string | null;
  triedAt: string;
  deviceOnline: boolean | null;
  error: string;
};

export type FieldSaveContext = {
  /** What the phone said about its connection (navigator.onLine). */
  deviceOnline: boolean | null;
  earlierFailures: FailedAttempt[];
};

export type FieldSaveResult = { ok: true } | { ok: false; message: string };
