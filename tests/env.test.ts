// Which address a sign-in link opens on (lib/env.ts appUrl): the copy of the
// app it was requested from, read from that copy's settings, never guessed.
import { describe, expect, it } from "vitest";
import { appUrl } from "@/lib/env";

describe("appUrl: where a sign-in link opens", () => {
  it("live app: uses APP_URL", () => {
    expect(appUrl({ VERCEL_ENV: "production", APP_URL: "https://app.onefields.app" })).toBe("https://app.onefields.app");
  });

  it("owner's Mac: uses APP_URL from .env.local", () => {
    expect(appUrl({ APP_URL: "http://localhost:3000" })).toBe("http://localhost:3000");
  });

  it("Vercel preview: uses the branch's preview address, not APP_URL", () => {
    expect(
      appUrl({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "onefield-git-some-branch-team.vercel.app", APP_URL: "https://app.onefields.app" }),
    ).toBe("https://onefield-git-some-branch-team.vercel.app");
  });

  it("a trailing slash is fine", () => {
    expect(appUrl({ APP_URL: "https://app.onefields.app/" })).toBe("https://app.onefields.app");
  });

  it("missing APP_URL stops with a clear message (no default)", () => {
    expect(() => appUrl({})).toThrow(/Missing environment variable APP_URL/);
    expect(() => appUrl({ APP_URL: "" })).toThrow(/APP_URL/);
  });

  it("a preview without its branch address stops (never falls back to APP_URL)", () => {
    expect(() => appUrl({ VERCEL_ENV: "preview", APP_URL: "https://app.onefields.app" })).toThrow(/VERCEL_BRANCH_URL/);
  });

  it("refuses anything that isn't a plain address", () => {
    for (const bad of [
      "app.onefields.app",
      "https://app.onefields.app/auth/confirm",
      "https://app.onefields.app?x=1",
      "https://user@app.onefields.app",
      "javascript:alert(1)",
      "ftp://app.onefields.app",
    ]) {
      expect(() => appUrl({ APP_URL: bad }), bad).toThrow();
    }
  });
});
