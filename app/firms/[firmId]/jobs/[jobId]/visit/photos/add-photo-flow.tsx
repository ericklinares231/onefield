"use client";
// Add a photo, in two steps: (1) take or pick it: the phone cuts out every
// hidden detail (GPS, camera, thumbnails) and reads the time it was taken,
// keeping the picture full size; (2) where on site and the work area, and the
// time: the photo's own, or a time the tech types with a reason ("entered
// later"; required when the file has none). Then Save.
// The cleaned photo and the answers stay on the phone until the server
// confirms, so an interruption never loses them.

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChoiceButtons } from "@/components/choice-buttons";
import { EnteredLaterFields, enteredLaterFrom, type LaterState, NOT_LATER } from "@/components/entered-later-fields";
import { BottomBar, FieldPage } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import { SaveStatus } from "@/components/save-status";
import styles from "@/components/ui.module.css";
import { cleanPhoto, photoTimeIso } from "@/lib/checks/photo-file";
import { checkShortText } from "@/lib/checks/short-text";
import type { FieldSaveRequest } from "@/lib/db/field-save-types";
import { dropPhotoDraft, keepPhotoDraft, readPhotoDraft } from "@/lib/db/photo-draft";
import { fileSize, MAX_PHOTO_BYTES, photoContentType } from "@/lib/db/photo-storage";
import { deleteUnsavedPhoto, uploadVisitPhoto } from "@/lib/db/photo-upload";
import { keepCopyOnPhone } from "@/lib/db/photo-copy";
import { KeepCopyToggle, useKeepCopy } from "./keep-copy-toggle";
import { useDraft } from "@/lib/db/use-draft";
import { NOT_SAVED, rememberFailedAttempt, useFieldSave } from "@/lib/db/use-field-save";
import { FixProblem, useProblem } from "@/components/fix-problem";
import { LoadingMark } from "@/components/loading-mark";

type Draft = {
  photoId: string;
  /** Set once a photo is picked and cleaned (its file is kept in IndexedDB). */
  kind: "jpeg" | "png" | null;
  takenAt: string | null;
  bytes: number;
  whereOnSite: string;
  /** "" until picked; null = not in a work area. */
  workArea: string | null | "";
  later: LaterState;
  step: 1 | 2;
  /** Fixed at the first Save tap, so a retry sends the same request. */
  tappedAt: string | null;
  /** The file reached storage: a retry only re-sends the save, not the photo. */
  uploaded: boolean;
  /** A copy was kept on this phone (once per photo, also after a reload). */
  copied?: boolean;
};

const NO_AREA = "\u0000none";
const phoneZone = (y: number, mo: number, d: number, h: number, mi: number, s: number) => new Date(y, mo - 1, d, h, mi, s).getTime();

export function AddPhotoFlow(props: {
  firmId: string;
  visitId: string;
  visitHref: string;
  address: string;
  workAreas: string[];
  /** A replacement for a deleted photo: its where and work area ("" = not picked). Kept in its own draft. */
  prefill: { whereOnSite: string; workArea: string | null | "" } | null;
}) {
  const router = useRouter();
  const save = useFieldSave(props.firmId);
  const stored = useDraft<Draft>(`${props.visitId}:photo${props.prefill ? ":replace" : ""}`, () => ({
    photoId: crypto.randomUUID(),
    kind: null,
    takenAt: null,
    bytes: 0,
    whereOnSite: props.prefill?.whereOnSite ?? "",
    workArea: props.prefill ? props.prefill.workArea : "",
    later: NOT_LATER,
    step: 1,
    tappedAt: null,
    uploaded: false,
  }));
  const d = stored.value;
  const patch = (p: Partial<Draft>) => stored.setValue((s) => ({ ...s, ...p }));
  const [file, setFile] = useState<Uint8Array | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useProblem();
  const [uploadFailed, setUploadFailed] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const busy = uploading || save.state.status === "saving";
  // A copy on this phone (owner, 2026-12-13): on unless turned off here; once per photo.
  const keepCopy = useKeepCopy();
  async function tapSave() {
    // The photo is still loading back from this phone (after a reload): say so, never a dead button.
    if (d.kind && !file) return setProblem("The photo is still loading on this phone. Tap Save photo again in a moment.");
    // The copy starts first, inside the tap (the phone allows saving a file only from the
    // person's own tap). On iPhone the save waits for the share sheet to close.
    if (keepCopy && file && d.kind && !d.copied && !("problem" in request())) {
      const outcome = await keepCopyOnPhone(file, d.kind, d.whereOnSite || "OneField photo");
      if (outcome === "kept") patch({ copied: true });
      if (outcome === "failed") return setProblem("The copy wasn't kept on this phone. Tap Save photo again to try, or turn off \"Keep a copy on this phone\".");
    }
    await submit();
  }

  // Coming back to a draft: bring back its photo from this phone, or start the pick again.
  useEffect(() => {
    if (!d.kind || file) return;
    let gone = false;
    void readPhotoDraft(d.photoId).then((bytes) => {
      if (gone) return;
      if (bytes) setFile(bytes);
      else stored.setValue((s) => ({ ...s, kind: null, step: 1 }));
    });
    return () => {
      gone = true;
    };
  }, [d.kind, d.photoId, file, stored]);

  useEffect(() => {
    if (!file || !d.kind) return;
    const url = URL.createObjectURL(new Blob([file as BlobPart], { type: photoContentType(d.kind) }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the preview follows the kept file
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, d.kind]);

  async function pick(chosen: File | undefined) {
    if (!chosen) return;
    setProblem(null);
    setReading(true);
    try {
      const cleaned = cleanPhoto(new Uint8Array(await chosen.arrayBuffer()));
      if (!cleaned.ok) return setProblem(cleaned.problem);
      if (cleaned.bytes.length > MAX_PHOTO_BYTES) return setProblem("This photo is too large (over 50 MB).");
      // The photo it replaces never saved: delete its file if it reached storage.
      if (d.uploaded && d.kind) await deleteUnsavedPhoto(props.firmId, props.visitId, d.photoId, d.kind);
      await dropPhotoDraft(d.photoId);
      const photoId = crypto.randomUUID();
      await keepPhotoDraft(photoId, cleaned.bytes);
      setFile(cleaned.bytes);
      patch({ photoId, kind: cleaned.kind, bytes: cleaned.bytes.length, takenAt: cleaned.takenAt ? photoTimeIso(cleaned.takenAt, phoneZone) : null, tappedAt: null, uploaded: false });
    } catch {
      setProblem("This photo couldn't be read. Take it again or pick another one.");
    } finally {
      setReading(false);
    }
  }

  function request(): FieldSaveRequest | { problem: string } {
    if (!d.kind) return { problem: "Take or pick a photo first." };
    const where = checkShortText(d.whereOnSite, "where on site this photo was taken");
    if (!where.ok) return { problem: where.problem };
    if (d.workArea === "") return { problem: "Pick the work area, or \"Not in a work area\"." };
    // No time in the file: the tech must type one. With one, they may change it.
    const later = enteredLaterFrom({ ...d.later, earlier: d.takenAt === null || d.later.earlier }, "Enter the time the photo was taken.", "Say why the time is entered by hand.");
    if (later && "problem" in later) return later;
    const enteredLater = later;
    return {
      type: "save-photo",
      photoId: d.photoId,
      visitId: props.visitId,
      kind: d.kind,
      workArea: d.workArea,
      whereOnSite: where.value,
      takenAt: d.takenAt,
      tappedAt: d.tappedAt ?? new Date().toISOString(),
      enteredLater,
    };
  }

  async function submit() {
    setProblem(null);
    setUploadFailed(null);
    const r = request();
    if ("problem" in r) return setProblem(r.problem);
    if (r.type !== "save-photo" || !file || !d.kind) return;
    if (!d.tappedAt) patch({ tappedAt: r.tappedAt });
    if (!d.uploaded) {
      setUploading(true);
      let up: Awaited<ReturnType<typeof uploadVisitPhoto>>;
      try {
        up = await uploadVisitPhoto(props.firmId, props.visitId, d.photoId, d.kind, file);
      } catch (e) {
        up = { ok: false, retry: true, message: "", detail: String(e) };
      } finally {
        setUploading(false);
      }
      if (!up.ok) {
        rememberFailedAttempt(props.firmId, r, up.detail);
        if (up.retry) setUploadFailed(NOT_SAVED);
        else setProblem(up.message);
        return;
      }
      patch({ uploaded: true });
    }
    if (!(await save.run(r))) return;
    await dropPhotoDraft(d.photoId);
    stored.clear();
    router.push(props.visitHref);
    router.refresh();
  }

  const back = { href: props.visitHref, label: "Visit" };
  const failedMessage = uploadFailed ?? (save.state.status === "failed" ? save.state.message : null);

  if (d.step === 1 || !d.kind) {
    return (
      <FieldPage back={back} eyebrow={props.address} title="Add photo" step={{ n: 1, of: 2, label: "Take or pick the photo" }}>
        {preview && d.kind ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the phone's own photo */}
            <img src={preview} alt="The photo to add" style={{ width: "100%", borderRadius: 8 }} />
            <p className={styles.muted} style={{ margin: 0 }}>
              Full size, {fileSize(d.bytes)}. Location and other hidden details were removed on this phone.
            </p>
          </>
        ) : (
          <p style={{ margin: 0 }}>Take or pick a photo from this visit. Location is removed.</p>
        )}
        <FixProblem problem={problem} />
        <label className={d.kind ? styles.secondary : styles.linkButton} style={{ textAlign: "center" }}>
          {reading ? <><LoadingMark onOrange={!d.kind} />Reading the photo…</> : d.kind ? "Pick a different photo" : "Take or pick a photo"}
          <input type="file" accept="image/*" hidden disabled={reading} onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        {d.kind && (
          <BottomBar>
            <button type="button" className={styles.primary} onClick={() => (setProblem(null), patch({ step: 2 }))}>
              Next
            </button>
          </BottomBar>
        )}
      </FieldPage>
    );
  }

  const areaValue = d.workArea === "" ? null : d.workArea === null ? NO_AREA : d.workArea;
  return (
    <FieldPage back={back} eyebrow={props.address} title="Add photo" step={{ n: 2, of: 2, label: "Where it was taken" }}>
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element -- a local preview of the phone's own photo
        <img src={preview} alt="The photo to add" style={{ width: "100%", maxHeight: 220, objectFit: "contain", borderRadius: 8 }} />
      )}
      <div className={styles.field}>
        <label htmlFor="photoWhere" className={styles.label}>
          Where on site
        </label>
        <input id="photoWhere" value={d.whereOnSite} disabled={busy} onChange={(e) => patch({ whereOnSite: e.target.value })} placeholder="e.g. NE corner, containment wall" className={styles.input} />
      </div>
      <ChoiceButtons
        label="Work area"
        options={[...props.workAreas.map((a) => ({ value: a, text: a })), { value: NO_AREA, text: "Not in a work area" }]}
        value={areaValue}
        disabled={busy}
        onChange={(v) => patch({ workArea: v === NO_AREA ? null : v })}
      />
      {d.takenAt ? (
        <>
          <p style={{ margin: 0 }}>
            Taken at <strong><LocalTime iso={d.takenAt} withDate /></strong> (the photo&apos;s own time).
          </p>
          <EnteredLaterFields
            id="photo"
            value={d.later}
            onChange={(later) => patch({ later })}
            disabled={busy}
            checkboxLabel="Change the time"
            timeLabel="Time taken"
            reasonPlaceholder="e.g. the camera's clock was off"
          />
        </>
      ) : (
        <>
          <Flag kind="review">No time in this photo. Enter when it was taken.</Flag>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label htmlFor="photoTime" className={styles.label}>
                Time taken
              </label>
              <input id="photoTime" type="time" value={d.later.time} disabled={busy} onChange={(e) => patch({ later: { ...d.later, time: e.target.value } })} className={styles.input} />
            </div>
            <div className={styles.field}>
              <label htmlFor="photoReason" className={styles.label}>
                Why it&apos;s entered by hand
              </label>
              <input id="photoReason" value={d.later.reason} disabled={busy} onChange={(e) => patch({ later: { ...d.later, reason: e.target.value } })} placeholder="e.g. screenshot of the manometer app" className={styles.input} />
            </div>
          </div>
        </>
      )}
      <KeepCopyToggle disabled={busy} />
      <FixProblem problem={problem} />
      <SaveStatus message={failedMessage} onRetry={() => void tapSave()} />
      <BottomBar>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => void tapSave()}>
          {uploading ? <><LoadingMark onOrange />Uploading…</> : save.state.status === "saving" ? "Saving…" : "Save photo"}
        </button>
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => patch({ step: 1 })}>
          Back
        </button>
      </BottomBar>
    </FieldPage>
  );
}
