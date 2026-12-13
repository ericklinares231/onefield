"use client";
// Delete a photo the tech took on their open visit, or delete it and take a
// replacement. Asks first (it can't be undone: the picture is deleted; a line
// saying a photo was removed stays for the reviewer). Saves through the one
// field-save path and shows "Not saved, tap to retry" on failure.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "@/components/flag";
import { SaveStatus } from "@/components/save-status";
import styles from "@/components/ui.module.css";
import { useFieldSave } from "@/lib/db/use-field-save";

const danger = { color: "var(--danger)" };

export function DeletePhotoButton(props: { firmId: string; visitId: string; photoId: string; label: string; retakeHref: string }) {
  const router = useRouter();
  const save = useFieldSave(props.firmId);
  const [asking, setAsking] = useState(false);
  const [then, setThen] = useState<"stay" | "retake">("stay");
  const busy = save.state.status === "saving";

  async function remove(next: "stay" | "retake") {
    setThen(next);
    const ok = await save.run({ type: "remove-photo", photoId: props.photoId, visitId: props.visitId });
    if (!ok) return;
    setAsking(false);
    if (next === "retake") router.push(props.retakeHref);
    else router.refresh();
  }

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={styles.secondary} style={danger}>
        Delete or replace
      </button>
    );
  }
  return (
    <div className={styles.stack}>
      <Flag kind="error" role="alert">
        Delete {props.label}? The picture is deleted and can&apos;t be brought back. A note that a photo was removed stays for the reviewer.
      </Flag>
      <SaveStatus message={save.state.status === "failed" ? save.state.message : null} onRetry={() => remove(then)} />
      <button type="button" disabled={busy} onClick={() => remove("retake")} className={styles.primary}>
        {busy && then === "retake" ? "Deleting…" : "Delete and take a new one"}
      </button>
      <button type="button" disabled={busy} onClick={() => remove("stay")} className={styles.secondary} style={danger}>
        {busy && then === "stay" ? "Deleting…" : "Just delete it"}
      </button>
      <button type="button" disabled={busy} onClick={() => (save.reset(), setAsking(false))} className={styles.secondary}>
        Cancel
      </button>
    </div>
  );
}
