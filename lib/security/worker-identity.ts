import "server-only";
// Encrypting a personal-sample worker's name and SSN last 4 on the server
// (AES-256-GCM), before they reach the database, and the keyed hash that finds
// the same worker on a job again without decrypting anything. The keys are
// server secrets (WORKER_DATA_KEY, WORKER_MATCH_KEY: 32 random bytes, base64);
// they are never in the database, the code or the phone. No key, no save:
// nothing is ever stored unencrypted. Values are never logged.

import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { normalizeWorkerName } from "@/lib/checks/worker";

export const KEY_ID = "k1";
const PREFIX = "v1:";

export class WorkerKeyMissing extends Error {
  constructor(which: string) {
    super(`The server secret ${which} isn't set, so worker details can't be saved or read.`);
  }
}

function key(which: "WORKER_DATA_KEY" | "WORKER_MATCH_KEY"): Buffer {
  const raw = process.env[which];
  if (!raw) throw new WorkerKeyMissing(which);
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new WorkerKeyMissing(which);
  return k;
}

/** Which field of which worker: bound into the encryption, so a value can't be moved to another row or field. */
type Field = "name" | "last4";
const aad = (workerId: string, field: Field) => Buffer.from(`worker:${workerId}:${field}`);

export function encryptField(plain: string, workerId: string, field: Field): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("WORKER_DATA_KEY"), iv);
  cipher.setAAD(aad(workerId, field));
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64");
}

/** Throws if the value was changed, moved to another worker or field, or made with another key. */
export function decryptField(stored: string, workerId: string, field: Field): string {
  if (!stored.startsWith(PREFIX)) throw new Error("Unknown worker data format");
  const buf = Buffer.from(stored.slice(PREFIX.length), "base64");
  if (buf.length < 29) throw new Error("Worker data is damaged");
  const decipher = createDecipheriv("aes-256-gcm", key("WORKER_DATA_KEY"), buf.subarray(0, 12));
  decipher.setAAD(aad(workerId, field));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
}

/** The same name and last 4 on the same job give the same hash; on another job, a different one. */
export function workerMatchHash(jobId: string, name: string, last4: string): string {
  return createHmac("sha256", key("WORKER_MATCH_KEY")).update(`${jobId}|${normalizeWorkerName(name)}|${last4}`).digest("hex");
}
