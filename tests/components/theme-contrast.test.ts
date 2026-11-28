// Readability of the colour theme (app/globals.css). Every text colour must be
// readable on the background it is shown on: at least 4.5:1 (WCAG AA), so
// screens stay readable in direct sun. Flags must not look like the brand.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");

function token(name: string): string {
  const match = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  if (!match) throw new Error(`Colour --${name} is missing from app/globals.css`);
  return match[1];
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE = "#ffffff";

// [what it is, text colour, background]
const PAIRS: [string, string, string][] = [
  ["white text on an orange button", WHITE, token("accent")],
  ["white text on a hovered button", WHITE, token("accent-dark")],
  ["white text on a pressed warning answer", WHITE, token("warn")],
  ["body text on the page", token("ink"), token("ground")],
  ["body text on a card", token("ink"), token("surface")],
  ["grey text on the page", token("muted"), token("ground")],
  ["grey text on a card", token("muted"), token("surface")],
  ["links on the page", token("accent-dark"), token("ground")],
  ["links on a card", token("accent-dark"), token("surface")],
  ["orange badge text", token("accent-dark"), token("accent-tint")],
  ["passed / done message", token("ok"), token("ok-tint")],
  ["flagged for the reviewer", token("warn"), token("warn-tint")],
  ["not saved", token("danger"), token("danger-tint")],
  ["delete button text", token("danger"), token("ground")],
];

describe("colour theme readability", () => {
  it.each(PAIRS)("%s is at least 4.5:1", (_what, text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it("the brand is burnt orange #be5103", () => {
    expect(token("accent").toLowerCase()).toBe("#be5103");
  });

  it("flags, passed and not-saved colours are all different from the brand", () => {
    const brand = [token("accent"), token("accent-dark"), token("accent-tint")];
    for (const c of [token("warn"), token("warn-tint"), token("ok"), token("ok-tint"), token("danger"), token("danger-tint")]) {
      expect(brand).not.toContain(c);
    }
  });
});
