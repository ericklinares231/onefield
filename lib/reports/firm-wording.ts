// The firm's own report wording, as the admin types it on the Report wording
// page: one box per paragraph, {placeholders} filled in by the app. Checked
// here before it's saved, and again when read back (a stored value that isn't
// the right shape is treated as not filled in). Pure.

import type { FirmWording } from "./final-report";

export const PLACEHOLDERS = ["dates", "firm", "short", "client", "area", "address", "ih", "samples", "blanks"] as const;
export const WORDING_STATES = ["MD", "VA", "DC"] as const;

type Field = { key: string; label: string; hint?: string; long?: boolean; optional?: boolean };

/** The boxes on the page, in the order of the report. A state's sentences are optional (fill in the states the firm works in). */
export const WORDING_FIELDS: { group: string; fields: Field[] }[] = [
  {
    group: "Letterhead",
    fields: [
      { key: "firmName", label: "Firm name as printed", hint: "e.g. Firm Environmental LLC" },
      { key: "shortName", label: "Short name used in the letter", hint: "e.g. FIRM" },
      { key: "contactLine", label: "Contact line (email · phone)" },
    ],
  },
  {
    group: "Project monitoring report",
    fields: [
      { key: "monitoring.re", label: "Re: line", hint: "e.g. Project monitoring during the removal of asbestos-containing materials (ACM) from {address}" },
      { key: "monitoring.intro", label: "First paragraph", long: true, hint: "e.g. On {dates}, {firm} ({short}) conducted on-site project monitoring … within {area} located at {address}." },
      { key: "monitoring.responsibilities", label: "Responsibilities paragraph", long: true },
      { key: "monitoring.airSampling", label: "Air sampling and analysis paragraph", long: true },
    ],
  },
  {
    group: "Final clearance report",
    fields: [
      { key: "clearance.re", label: "Re: line", hint: "e.g. PCM final clearance at {address}" },
      { key: "clearance.intro", label: "First paragraph", long: true, hint: "e.g. On {dates}, {firm} ({short}) representative, {ih} conducted a final visual inspection and PCM final clearance within {area} located at {address}." },
      { key: "clearance.visual", label: "Final visual inspection paragraph", long: true },
      { key: "clearance.sampling", label: "Sampling paragraph", long: true, hint: "e.g. A total of {samples} air samples and {blanks} field blanks were collected …" },
    ],
  },
  {
    group: "Both reports",
    fields: [
      { key: "scopeLeadIn", label: "Before the scope table", hint: "e.g. The scope of the abatement activities included the following materials and their general location:" },
      { key: "resultPass", label: "Passing clearance result (printed only when every clearance sample is below 0.01 f/cc)", long: true },
    ],
  },
  ...WORDING_STATES.map((s) => ({
    group: `${s} sentences (leave both empty if the firm doesn't work in ${s})`,
    fields: [
      { key: `states.${s}.reoccupancy`, label: "Re-occupancy level", long: true, optional: true },
      { key: `states.${s}.regulation`, label: "Regulation the clearance follows", long: true, optional: true },
    ],
  })),
];

const ALL = WORDING_FIELDS.flatMap((g) => g.fields);
const MAX = 2000;

/** The typed boxes (key → text) as the firm's wording, or what to fix. */
export function readWording(typed: Record<string, string>): { ok: true; wording: FirmWording } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const v = (key: string) => (typed[key] ?? "").replace(/\r\n/g, "\n").trim();
  for (const f of ALL) {
    const t = v(f.key);
    if (!t && !f.optional) problems.push(`${f.label}: fill this in.`);
    if (t.length > MAX) problems.push(`${f.label}: at most ${MAX} characters.`);
    if (["firmName", "shortName", "contactLine"].includes(f.key) && /\{\w*\}/.test(t)) problems.push(`${f.label}: type it as printed; {placeholders} go in the paragraphs.`);
    else for (const m of t.matchAll(/\{(\w*)\}/g)) {
      if (!(PLACEHOLDERS as readonly string[]).includes(m[1])) problems.push(`${f.label}: {${m[1]}} isn't one the app fills in (use ${PLACEHOLDERS.map((p) => `{${p}}`).join(" ")}).`);
    }
  }
  const states: FirmWording["states"] = {};
  for (const s of WORDING_STATES) {
    const re = v(`states.${s}.reoccupancy`);
    const reg = v(`states.${s}.regulation`);
    if (re && reg) states[s] = { reoccupancy: re, regulation: reg };
    else if (re || reg) problems.push(`${s}: fill in both sentences, or leave both empty.`);
  }
  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    wording: {
      firmName: v("firmName"),
      shortName: v("shortName"),
      contactLine: v("contactLine"),
      monitoring: { re: v("monitoring.re"), intro: v("monitoring.intro"), responsibilities: v("monitoring.responsibilities"), airSampling: v("monitoring.airSampling") },
      clearance: { re: v("clearance.re"), intro: v("clearance.intro"), visual: v("clearance.visual"), sampling: v("clearance.sampling") },
      scopeLeadIn: v("scopeLeadIn"),
      resultPass: v("resultPass"),
      states,
    },
  };
}

/** The stored wording back as the boxes (key → text). */
export function wordingBoxes(w: FirmWording | null): Record<string, string> {
  if (!w) return {};
  const out: Record<string, string> = {
    firmName: w.firmName,
    shortName: w.shortName,
    contactLine: w.contactLine,
    scopeLeadIn: w.scopeLeadIn,
    resultPass: w.resultPass,
  };
  for (const [k, t] of Object.entries(w.monitoring)) out[`monitoring.${k}`] = t;
  for (const [k, t] of Object.entries(w.clearance)) out[`clearance.${k}`] = t;
  for (const [s, t] of Object.entries(w.states)) {
    out[`states.${s}.reoccupancy`] = t.reoccupancy;
    out[`states.${s}.regulation`] = t.regulation;
  }
  return out;
}

/** A stored value read back: the wording only if it has the right shape and passes the same checks. */
export function storedWording(raw: unknown): FirmWording | null {
  if (!raw || typeof raw !== "object") return null;
  try {
    const r = readWording(wordingBoxes(raw as FirmWording));
    return r.ok ? r.wording : null;
  } catch {
    return null;
  }
}
