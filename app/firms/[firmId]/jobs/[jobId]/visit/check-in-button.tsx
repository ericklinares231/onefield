"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "@/components/ui.module.css";
import { useFieldSave } from "@/lib/db/use-field-save";
import { SaveStatus } from "@/components/save-status";

/** The big Check in button. The time is the moment it's tapped. */
export function CheckInButton({ firmId, jobId }: { firmId: string; jobId: string }) {
  const router = useRouter();
  const save = useFieldSave(firmId);
  // Made once, so a retry is recognised as the same check-in.
  const [visitId] = useState(() => crypto.randomUUID());

  async function checkIn() {
    // Kept in "Waiting to send" with no signal: the screen shows the waiting check-in.
    if ((await save.run({ type: "check-in", visitId, jobId, tappedAt: new Date().toISOString() })) === "saved") router.refresh();
  }

  if (save.state.status === "failed") {
    return <SaveStatus message={save.state.message} onRetry={() => void save.retry().then((ok) => ok === "saved" && router.refresh())} />;
  }
  return (
    <button
      type="button"
      onClick={checkIn}
      disabled={save.state.status === "saving"}
      className={styles.primary}
      style={{ minHeight: 64, fontSize: 20 }}
    >
      {save.state.status === "saving" ? "Checking in…" : "Check in"}
    </button>
  );
}
