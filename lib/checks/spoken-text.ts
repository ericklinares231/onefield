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

/**
 * A note is marked spoken while any part of a phrase Speak added is still in it: the
 * whole phrase if it's short, or any 3 words in a row of it (fixing a word counts as
 * checking it, not retyping). Deleting every spoken phrase, or emptying the box,
 * makes it a typed note again.
 */
export function stillSpoken(phrases: readonly string[], body: string): boolean {
  const text = body.replace(/\s+/g, " ");
  return phrases.some((p) => {
    const words = p.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return false;
    if (words.length <= 3) return text.includes(words.join(" "));
    for (let i = 0; i + 3 <= words.length; i++) if (text.includes(words.slice(i, i + 3).join(" "))) return true;
    return false;
  });
}

