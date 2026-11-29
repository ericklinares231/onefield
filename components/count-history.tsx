// A sample counted more than once: every count, oldest first, for the reviewer.
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import type { SampleCount } from "@/lib/db/samples";

export function CountHistory({ counts }: { counts: SampleCount[] }) {
  if (counts.length < 2) return null;
  return (
    <Flag kind="review">
      Counted {counts.length} times; the newest is used.
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        {counts.map((c) => (
          <li key={c.id}>
            <LocalTime iso={c.savedAt} withDate />: {c.fibers} / {c.fields} fields, by {c.by}
            {c.recountReason ? ` (${c.recountReason})` : ""}
          </li>
        ))}
      </ul>
    </Flag>
  );
}
