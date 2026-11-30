// Worker identity encryption (air samples step 4): a round trip works; a value
// changed, moved to another worker or field, or read with another key is
// refused; no key means no save; the same worker is matched on a job but not
// across jobs. Test keys only (random, made here).
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decryptField, encryptField, WorkerKeyMissing, workerMatchHash } from "@/lib/security/worker-identity";

const W1 = "11111111-1111-4111-8111-111111111111";
const W2 = "22222222-2222-4222-8222-222222222222";
const JOB_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const JOB_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

beforeEach(() => {
  process.env.WORKER_DATA_KEY = randomBytes(32).toString("base64");
  process.env.WORKER_MATCH_KEY = randomBytes(32).toString("base64");
});
afterEach(() => {
  delete process.env.WORKER_DATA_KEY;
  delete process.env.WORKER_MATCH_KEY;
});

describe("encrypting a worker's name and SSN last 4", () => {
  it("round trip; the stored text never contains the value", () => {
    const stored = encryptField("Jordan Example", W1, "name");
    expect(stored.startsWith("v1:")).toBe(true);
    expect(stored).not.toContain("Jordan");
    expect(decryptField(stored, W1, "name")).toBe("Jordan Example");
    expect(decryptField(encryptField("0427", W1, "last4"), W1, "last4")).toBe("0427");
  });

  it("the same value encrypts differently each time", () => {
    expect(encryptField("0427", W1, "last4")).not.toBe(encryptField("0427", W1, "last4"));
  });

  it("a changed value, or one moved to another worker or field, is refused", () => {
    const stored = encryptField("0427", W1, "last4");
    const raw = Buffer.from(stored.slice(3), "base64");
    raw[raw.length - 1] ^= 1;
    expect(() => decryptField(`v1:${raw.toString("base64")}`, W1, "last4")).toThrow();
    expect(() => decryptField(stored, W2, "last4")).toThrow();
    expect(() => decryptField(stored, W1, "name")).toThrow();
  });

  it("another key can't read it", () => {
    const stored = encryptField("0427", W1, "last4");
    process.env.WORKER_DATA_KEY = randomBytes(32).toString("base64");
    expect(() => decryptField(stored, W1, "last4")).toThrow();
  });

  it("no key (or a wrong-sized one): nothing is encrypted, never stored as typed", () => {
    delete process.env.WORKER_DATA_KEY;
    expect(() => encryptField("0427", W1, "last4")).toThrow(WorkerKeyMissing);
    process.env.WORKER_DATA_KEY = Buffer.from("short").toString("base64");
    expect(() => encryptField("0427", W1, "last4")).toThrow(WorkerKeyMissing);
  });
});

describe("finding the same worker again", () => {
  it("the same name (any spacing, case or accents) and last 4 on a job match", () => {
    expect(workerMatchHash(JOB_A, "José  Example", "0427")).toBe(workerMatchHash(JOB_A, "jose example", "0427"));
  });

  it("a different last 4, or another job, doesn't match", () => {
    expect(workerMatchHash(JOB_A, "Jose Example", "0427")).not.toBe(workerMatchHash(JOB_A, "Jose Example", "0428"));
    expect(workerMatchHash(JOB_A, "Jose Example", "0427")).not.toBe(workerMatchHash(JOB_B, "Jose Example", "0427"));
  });

  it("no match key: refused", () => {
    delete process.env.WORKER_MATCH_KEY;
    expect(() => workerMatchHash(JOB_A, "Jose Example", "0427")).toThrow(WorkerKeyMissing);
  });
});
