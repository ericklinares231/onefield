// Marks a page as today's open visit, so the phone may keep a copy of it for when
// there's no signal (public/sw.js, offline step B). Only on the visit you're checked
// in to and its Start a sample screen; nothing else is kept.
export function KeepOnPhone({ visitId }: { visitId: string }) {
  return <div hidden data-onefield-keep={visitId} />;
}
