// What a field screen can ask to save, and what it gets back. Shared by the
// browser and the server. Every field save goes through saveFieldEntry
// (lib/db/field-save.ts); screens never save any other way, so offline sync
// can be added there later.
import type { BriefingAnswers, BriefingGroup, Confirmation } from "@/lib/checks/briefing";
import type { TappedItem } from "@/lib/checklists/pre-work";
import type { RemovalMethod } from "@/lib/checklists/removal-methods";
import type { MaterialCategory } from "@/lib/checks/job-setup";
import type { DetailsInput } from "@/lib/checks/visit-details";
import type { MaterialUnit } from "./materials";

/** A time typed in afterwards instead of tapped live; always needs a reason. */
export type EnteredLater = { at: string; reason: string };

export type FieldSaveRequest =
  | { type: "check-in"; visitId: string; jobId: string; tappedAt: string }
  | { type: "add-note"; lineId: string; visitId: string; tappedAt: string; body: string; enteredLater: EnteredLater | null; spoken: boolean }
  | { type: "check-out"; visitId: string; tappedAt: string; enteredLater: EnteredLater | null }
  | {
      type: "save-briefing";
      briefingId: string;
      visitId: string;
      workArea: string;
      tappedAt: string;
      enteredLater: EnteredLater | null;
      answers: BriefingAnswers;
      /** The earlier briefing the screen started from (null on day 1 for this work area). */
      carriedFrom: string | null;
      /** On a carried-over briefing: each line tapped Same or Change. */
      confirmations: Partial<Record<BriefingGroup, Confirmation>> | null;
    }
  | {
      type: "save-inspection";
      inspectionId: string;
      briefingId: string;
      visitId: string;
      tappedAt: string;
      enteredLater: EnteredLater | null;
      /** The reading exactly as typed, or "no manometer on site". */
      manometer: { typed: string } | { none: true };
      /** Crew licensed (yes/no) and the number of workers as typed. */
      crew: { licensed: boolean; workers: string };
      items: TappedItem[];
      workAuthorized: boolean;
      notAuthorizedReason: string | null;
    }
  | {
      type: "save-scope";
      /** Made on the phone once per work area; the same id again adds more items to today's scope. */
      scopeId: string;
      briefingId: string;
      visitId: string;
      tappedAt: string;
      enteredLater: EnteredLater | null;
      /** "No removal today (prep / setup only)". */
      noRemoval: boolean;
      /** The earlier scope for this work area the screen started from (null if none). */
      carriedFrom: string | null;
      /** Address-only job: rows the tech enters on site (become "entered by tech" on the list). */
      newMaterials: SiteMaterial[];
      items: ScopeItemRequest[];
    }
  | {
      type: "save-scope-change";
      changeId: string;
      /** The id for the row this change adds to the work area's list. */
      materialRowId: string;
      scopeItemId: string;
      visitId: string;
      tappedAt: string;
      enteredLater: EnteredLater | null;
      material: string;
      location: string;
      approvedBy: string;
      basis: "tested" | "assumed";
      basisNote: string | null;
      /** As typed, with its unit; both or neither. */
      quantity: string | null;
      unit: MaterialUnit | null;
    }
  | DetailsRequest
  | SampleRequest
  | MinimumsRequest;

/**
 * The worker on a personal or excursion sample: one already on the job, or a
 * new one typed on site (encrypted on the server; never logged).
 */
export type WorkerPick = { kind: "existing"; workerId: string } | { kind: "new"; workerId: string; name: string; last4: string };

/** Air samples (step 1: samples and pumps; step 2: fiber counts; step 4: workers). */
export type SampleRequest =
  | {
      type: "start-sample";
      /** Made on the phone; a retry with the same id doesn't save twice. The sample ID (MMDDYY-NN) is given by the database. */
      sampleId: string;
      visitId: string;
      workArea: string;
      /** A code from the firm's list (FB, BG, EV, ...). */
      sampleType: string;
      method: "PCM" | "TEM";
      location: string;
      /** As typed, LPM; null for a field blank (no pump). */
      flowPre: string | null;
      /** When the tech tapped "Calibrated now" (null if they didn't). */
      calibratedAt: string | null;
      /** The Start pump tap (or the time the blank was set out). */
      tappedAt: string;
      enteredLater: EnteredLater | null;
      /** The phone's time zone, minutes east of UTC. */
      utcOffsetMinutes: number;
      /** Personal (BZ) and excursion (EX) samples only: the worker, picked or typed. */
      worker: WorkerPick | null;
    }
  | {
      type: "stop-sample";
      sampleId: string;
      visitId: string;
      /** As typed, LPM. */
      flowPost: string;
      tappedAt: string;
      enteredLater: EnteredLater | null;
    }
  | {
      type: "set-clearance-area";
      areaId: string;
      visitId: string;
      workArea: string;
      /** As typed: whole square feet. */
      squareFeet: string;
    }
  | {
      /** A PCM fiber count (step 2). A recount is a new count with a reason. */
      type: "count-sample";
      countId: string;
      sampleId: string;
      visitId: string;
      /** As typed: whole or half fibers. */
      fibers: string;
      /** As typed: fields counted (100 unless changed). */
      fields: string;
      /** Required when the sample already has a count. */
      recountReason: string | null;
    };

/** Sampling minimums (air samples step 3): today's work and the IH's on-site changes. */
export type MinimumsRequest =
  | {
      type: "set-activities";
      /** Made on the phone; a retry with the same id doesn't save twice. */
      activityId: string;
      visitId: string;
      workArea: string;
      prep: boolean;
      abatement: boolean;
      clearance: boolean;
    }
  | {
      /** "Fix and check again" after work was stopped or not authorized yet. */
      type: "save-recheck";
      recheckId: string;
      inspectionId: string;
      visitId: string;
      tappedAt: string;
      enteredLater: EnteredLater | null;
      cause: string;
      fix: string;
      /** The new reading as typed; null when the work area has no containment. */
      typed: string | null;
      workAuthorized: boolean;
    }
  | {
      /** A photo already uploaded to storage (cleaned of hidden details on the phone). */
      type: "save-photo";
      photoId: string;
      visitId: string;
      kind: "jpeg" | "png";
      /** One of the visit's work areas, or null: not tied to a work area. */
      workArea: string | null;
      whereOnSite: string;
      /** The time read from the photo file; null when the file has none. */
      takenAt: string | null;
      tappedAt: string;
      /** A time typed by the tech, with a reason: required when the file has no time, optional to change it. */
      enteredLater: EnteredLater | null;
    }
  | { type: "remove-photo"; photoId: string; visitId: string }
  | {
      type: "change-minimum";
      changeId: string;
      visitId: string;
      workArea: string;
      rule: "prep_background" | "abatement_area" | "clearance";
      /** As typed: a whole number, 0 to 20. */
      minimum: string;
      appliesTo: "today" | "job";
      reason: string;
    };

/** Visit details as the screen sends them (checked again on the server). */
export type DetailsRequest = {
  type: "save-visit-details";
  /** Made on the phone for this version. */
  detailsId: string;
  visitId: string;
  /** The version the screen started from (null for the first save): an edit never overwrites, it adds a version. */
  basedOn: string | null;
  tappedAt: string;
  /** The phone's time zone, minutes east of UTC. */
  utcOffsetMinutes: number;
  input: DetailsInput;
};

/** A material row a tech enters on site for a job that came with only an address. */
export type SiteMaterial = {
  id: string;
  material: string;
  location: string;
  /** As typed, with its unit; both or neither. */
  quantity: string | null;
  unit: MaterialUnit | null;
  asbestosContent: string | null;
  category: MaterialCategory | null;
  /** Where it came from: one of TECH_SOURCES. */
  source: string;
};

/** One thing being removed today: a list row (or a new site row), or typed what and where. */
export type ScopeItemRequest = {
  id: string;
  materialId: string | null;
  typedMaterial: string | null;
  typedLocation: string | null;
  removalMethod: RemovalMethod;
  removalOther: string | null;
};

/** A save that never reached the server, reported with the next one that does. */
export type FailedAttempt = {
  /** The firm the save was for (missing on entries kept by an older version of the app). */
  firmId?: string | null;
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

/**
 * `earlierLogged`: the earlier failures sent with this save reached the save log (else the phone keeps them).
 * `tryAgain`: not saved because of a passing problem (the database, or signed out), not because the entry is wrong.
 */
export type FieldSaveResult = ({ ok: true } | { ok: false; message: string; tryAgain?: boolean }) & { earlierLogged?: boolean };
