// "What the records say" for something typed that isn't on the list: the
// list rows at the same place, and a similar material listed elsewhere.
import { Flag } from "@/components/flag";
import { describeRow, type ListRecords } from "@/lib/checks/scope";

export function ListRecordsBox({ workArea, records }: { workArea: string; records: ListRecords }) {
  return (
    <Flag kind="review">
      <strong>Not on the material list.</strong> It will be flagged for the reviewer and needs a scope change record.
      <br />
      <br />
      <strong>What the list has there ({workArea}):</strong>{" "}
      {records.atLocation.length === 0 ? "nothing at that place." : null}
      {records.atLocation.length > 0 && (
        <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>
          {records.atLocation.map((r) => (
            <li key={r.id}>{describeRow(r)}</li>
          ))}
        </ul>
      )}
      {records.sameMaterialElsewhere.length > 0 && (
        <>
          <br />
          <strong>A similar material listed elsewhere:</strong>
          <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>
            {records.sameMaterialElsewhere.slice(0, 5).map((r) => (
              <li key={r.id}>{describeRow(r)}</li>
            ))}
          </ul>
        </>
      )}
    </Flag>
  );
}
