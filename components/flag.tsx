// A flag or message in color + icon + words (never color alone):
//   review    something the reviewer will see (failing manometer, not on the list)
//   not-saved the save didn't reach the server
//   fix       something to fix before saving (a missing answer)
//   error     something went wrong (couldn't send, couldn't create); says what to do.
//             White with a thick red border, so it never looks like "Not saved".
//   waiting   kept on this phone, sent by itself when signal comes back (not saved yet)
//   info      worth knowing, nothing wrong
//   ok        done or passing
import type { ReactNode } from "react";
import f from "./field.module.css";

export type FlagKind = "review" | "not-saved" | "fix" | "error" | "waiting" | "info" | "ok";

const CLASS: Record<FlagKind, string> = {
  review: f.flagReview,
  "not-saved": f.flagNotSaved,
  fix: f.flagFix,
  error: f.flagError,
  waiting: f.flagReview,
  info: f.flagInfo,
  ok: f.flagOk,
};

/** Read out before the words, for screen readers (the icon carries it visually). */
const SPOKEN: Record<FlagKind, string> = {
  review: "Flagged: ",
  "not-saved": "Not saved: ",
  fix: "Before saving: ",
  error: "Problem: ",
  waiting: "Waiting for signal: ",
  info: "",
  ok: "",
};

function Icon({ kind }: { kind: FlagKind }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (kind) {
    case "review":
      return (
        <svg {...common}>
          <path d="M12 3 2 21h20L12 3z" />
          <path d="M12 10v5M12 18h.01" />
        </svg>
      );
    case "not-saved":
    case "error":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" />
          <path d="m8.5 8.5 7 7M15.5 8.5l-7 7" />
        </svg>
      );
    case "fix":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 7v6M12 16.5h.01" />
        </svg>
      );
    case "waiting":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "info":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 11v6M12 7.5h.01" />
        </svg>
      );
    case "ok":
      return (
        <svg {...common}>
          <path d="M5 12.5l4.5 4.5L19 7" />
        </svg>
      );
  }
}

export function Flag({ kind, children, role }: { kind: FlagKind; children: ReactNode; role?: "alert" | "status" }) {
  return (
    <div className={`${f.flag} ${CLASS[kind]}`} role={role}>
      <Icon kind={kind} />
      <div className={f.flagBody}>
        <div>
          {SPOKEN[kind] && <span className={f.srOnlyText}>{SPOKEN[kind]}</span>}
          {children}
        </div>
      </div>
    </div>
  );
}

/** Like Flag, but with buttons or links under the words (e.g. Retry). */
export function FlagWithActions({ kind, children, actions, role }: { kind: FlagKind; children: ReactNode; actions: ReactNode; role?: "alert" }) {
  return (
    <div className={`${f.flag} ${CLASS[kind]}`} role={role}>
      <Icon kind={kind} />
      <div className={f.flagBody} style={{ flex: 1 }}>
        <div>
          {SPOKEN[kind] && <span className={f.srOnlyText}>{SPOKEN[kind]}</span>}
          {children}
        </div>
        {actions}
      </div>
    </div>
  );
}
