// "Photos" on a visit: each photo's time, work area and where on site, with a
// link to open it (links work for a few minutes; storage is private). Removed
// photos stay listed as "removed by …, at …" for the reviewer. On the tech's
// own open visit: Add photo, and Delete or replace on their own photos.
// Photos open on tap (full size) so the page stays light on a weak signal.
import Link from "next/link";
import { DeletePhotoButton } from "@/components/delete-photo-button";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import type { VisitPhoto } from "@/lib/db/photos";

/** "3.2 MB", or "40 KB" for a small file (never "0.0 MB"). */
export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);

export function PhotosSection(props: {
  photos: VisitPhoto[];
  /** The tech's own open visit: can add, and delete their own photos. */
  editable?: { firmId: string; visitId: string; userId: string; newHref: string };
}) {
  const { photos, editable } = props;
  let n = 0;
  const numbered = photos.map((p) => ({ ...p, number: p.removed ? null : ++n }));
  if (photos.length === 0 && !editable) return null;

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <h2 className={styles.h2}>Photos</h2>
      {n === 0 && <p className={styles.muted}>No photos yet.</p>}
      <ul className={styles.list}>
        {numbered.map((p) =>
          p.removed ? (
            <li key={p.id} className={styles.row}>
              <span className={styles.muted}>
                A photo ({p.whereOnSite}) was removed by {p.removed.by} at <LocalTime iso={p.removed.at} withDate />.
              </span>
            </li>
          ) : (
            <li key={p.id} className={`${styles.row} ${styles.stack}`} style={{ alignItems: "stretch" }}>
              <span>
                <strong>Photo {p.number}</strong> · <LocalTime iso={p.takenAt} /> · {p.workArea ?? "Not in a work area"}
              </span>
              <span>{p.whereOnSite}</span>
              {p.enteredLater && (
                <span className={styles.muted}>
                  {p.fileTakenAt ? (
                    <>
                      Time changed by hand from <LocalTime iso={p.fileTakenAt} withDate /> (the photo&apos;s own time): {p.laterReason}
                    </>
                  ) : (
                    <>Time entered by hand (the photo had none): {p.laterReason}</>
                  )}
                </span>
              )}
              <span className={styles.muted}>Taken by {p.by}</span>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer" className={`${styles.secondary} ${f.buttonLink}`}>
                  Open photo ({fileSize(p.bytes)})
                </a>
              ) : (
                <Flag kind="review">This photo&apos;s link couldn&apos;t be made. Reload the page.</Flag>
              )}
              {editable && p.createdBy === editable.userId && (
                <DeletePhotoButton
                  firmId={editable.firmId}
                  visitId={editable.visitId}
                  photoId={p.id}
                  label={`photo ${p.number}`}
                  retakeHref={`${editable.newHref}?where=${encodeURIComponent(p.whereOnSite)}&area=${p.workArea === null ? "none" : encodeURIComponent(p.workArea)}`}
                />
              )}
            </li>
          ),
        )}
      </ul>
      {editable && (
        <Link href={editable.newHref} className={`${styles.secondary} ${f.buttonLink}`}>
          Add photo
        </Link>
      )}
    </section>
  );
}
