// When an entry reached the server, or "not sent yet" for one still on this phone.
import { LocalTime } from "./local-time";

export function SavedTime({ iso }: { iso: string }) {
  return iso ? <>saved <LocalTime iso={iso} /></> : <>not sent yet</>;
}
