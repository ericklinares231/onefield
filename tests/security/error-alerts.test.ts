import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { scrub } from "@/lib/error-alerts";

describe("error alerts send nothing about people or firms", () => {
  it("drops the user, cookies, headers, body, query, extras and every breadcrumb but navigation", () => {
    const event = {
      type: undefined,
      message: "TypeError: x is undefined",
      user: { id: "u1", email: "tech.t@example.test" },
      request: {
        url: "https://app.example.test/firms/f1/jobs/j1/report?signoff=s1&email=a@example.test",
        method: "POST",
        cookies: { "sb-access-token": "secret" },
        headers: { authorization: "Bearer secret" },
        data: { note: "Worker Name, SSN 1234" },
        query_string: "email=a@example.test",
      },
      extra: { body: "Worker Name" },
      breadcrumbs: [
        { category: "console", message: "typed: Worker Name 1234" },
        { category: "ui.click", message: "button: Save Worker Name" },
        { category: "navigation", data: { from: "/firms/f1?x=Name", to: "/firms/f1/jobs/j1" } },
      ],
    } as unknown as ErrorEvent;
    const out = scrub(event);
    const text = JSON.stringify(out);
    expect(text).not.toMatch(/example\.test\b.*@|secret|Worker Name|1234|signoff=/);
    expect(out.user).toBeUndefined();
    expect(out.request).toEqual({ url: "https://app.example.test/firms/f1/jobs/j1/report", method: "POST" });
    expect(out.breadcrumbs).toEqual([{ category: "navigation", data: { from: "/firms/f1", to: "/firms/f1/jobs/j1" } }]);
    expect(out.message).toBe("TypeError: x is undefined");
  });
});
