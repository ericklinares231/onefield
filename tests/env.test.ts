// Where a sign-in link opens (lib/env.ts): read from this copy's settings,
// never guessed, never from the request.
import { describe, expect, it } from "vitest";
import { appUrl, liveAppUrl } from "@/lib/env";

describe("appUrl: where a login-page link opens", () => {
  it("live app and previews: APP_URL is the live address", () => {
    expect(appUrl({ VERCEL_ENV: "production", APP_URL: "https://app.onefields.app" })).toBe("https://app.onefields.app");
    expect(appUrl({ VERCEL_ENV: "preview", APP_URL: "https://app.onefields.app" })).toBe("https://app.onefields.app");
  });

  it("owner's Mac: APP_URL from .env.local", () => {
    expect(appUrl({ APP_URL: "http://localhost:3000" })).toBe("http://localhost:3000");
  });

  it("a preview never uses its own address (no wildcard on the allow list)", () => {
    expect(appUrl({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "onefield-git-x-team.vercel.app", APP_URL: "https://app.onefields.app" })).toBe(
      "https://app.onefields.app",
    );
  });

  it("a trailing slash is fine", () => {
    expect(appUrl({ APP_URL: "https://app.onefields.app/" })).toBe("https://app.onefields.app");
  });

  it("missing APP_URL stops with a clear message (no default)", () => {
    expect(() => appUrl({})).toThrow(/Missing environment variable APP_URL/);
    expect(() => appUrl({ APP_URL: "" })).toThrow(/APP_URL/);
  });

  it("refuses anything that isn't a plain address", () => {
    for (const bad of [
      "app.onefields.app",
      "https://app.onefields.app/auth/confirm",
      "https://app.onefields.app?x=1",
      "https://user@app.onefields.app",
      "https://:secret@app.onefields.app",
      "javascript:alert(1)",
      "ftp://app.onefields.app",
    ]) {
      expect(() => appUrl({ APP_URL: bad }), bad).toThrow();
    }
  });
});

describe("liveAppUrl: where an invitation link opens", () => {
  it("is LIVE_APP_URL, even on the owner's Mac", () => {
    expect(liveAppUrl({ APP_URL: "http://localhost:3000", LIVE_APP_URL: "https://app.onefields.app" })).toBe("https://app.onefields.app");
  });

  it("missing LIVE_APP_URL stops (never falls back to APP_URL)", () => {
    expect(() => liveAppUrl({ APP_URL: "https://app.onefields.app" })).toThrow(/LIVE_APP_URL/);
  });
});
