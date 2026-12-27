// The words shown on screen for stored codes. One place, so every screen
// says the same thing.
import type { JobType, MaterialCategory } from "@/lib/checks/job-setup";
import type { Role } from "@/lib/db/memberships";
import type { JobStatus } from "@/lib/db/jobs";
import type { DocumentKind } from "@/lib/db/documents";
import type { MaterialSource, MaterialUnit } from "@/lib/db/materials";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  reviewer: "Reviewer",
  tech: "Field tech",
};

export const JOB_TYPE_LABEL: Record<JobType, string> = {
  asbestos_monitoring: "Asbestos project monitoring",
  asbestos_clearance_va: "Asbestos final clearance (PCM) (VA)",
  asbestos_clearance_md: "Asbestos final clearance (PCM) (MD)",
  mold_assessment: "Mold assessment",
};

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  setup: "Setting up",
  active: "Active",
  complete: "Complete",
  cancelled: "Cancelled",
};

export const CATEGORY_LABEL: Record<MaterialCategory, string> = {
  friable: "Friable",
  category_1: "Cat. I non-friable",
  category_2: "Cat. II non-friable",
};

export const UNIT_LABEL: Record<MaterialUnit, string> = {
  SF: "SF",
  LF: "LF",
  each: "each",
};

export const SOURCE_LABEL: Record<MaterialSource, string> = {
  inspection_report: "Inspection report",
  work_plan: "Work plan",
  other_document: "Document",
  tech_entered: "Entered by tech",
  quick_job: "Quick job (typed by the office)",
};

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  inspection_report: "Inspection report",
  work_plan: "Contractor work plan",
  other: "Document",
};

/** Where a tech's on-site scope came from (stored as the row's source detail). */
export const TECH_SOURCES = [
  "Supervisor briefing",
  "Contractor work plan",
  "Client email",
  "Seen on site",
] as const;
