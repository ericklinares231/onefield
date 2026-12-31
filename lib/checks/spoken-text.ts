// Spoken notes (owner, 2026-12-31): what the phone heard is added to the note box
// as is, after what's already there. The tech reads it and can fix it before
// saving; nothing rewrites it. Pure, so it's tested without a microphone.

/** The note box after adding what was heard: one space between, nothing else changed. */
export function addHeard(body: string, heard: string): string {
  const words = heard.trim();
  if (!words) return body;
  if (!body.trim()) return words;
  return /\s$/.test(body) ? body + words : `${body} ${words}`;
}

/** A note is marked spoken when Speak added words to it and the box wasn't emptied after. */
export function stillSpoken(spoken: boolean, body: string): boolean {
  return spoken && body.trim().length > 0;
}
