"use client";
// Keeps an unsaved photo's file on this phone (IndexedDB: photos are too big
// for the form draft), so a tech interrupted mid-photo comes back to it (field
// rule 4). Only the cleaned file is kept, never the original with its hidden
// details. Deleted after the server confirms the save, and with every other
// draft at check-out and sign-out (clearAllDrafts).

const DB = "onefield-photo-drafts";
const STORE = "photos";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise<T | null>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    }).finally(() => db.close());
  } catch {
    // Storage can be switched off (private browsing); the form still works, it just can't resume.
    return null;
  }
}

export const keepPhotoDraft = (photoId: string, bytes: Uint8Array) => run<void>("readwrite", (s) => s.put(bytes, photoId));
export const readPhotoDraft = (photoId: string) => run<Uint8Array>("readonly", (s) => s.get(photoId));
export const dropPhotoDraft = (photoId: string) => run<void>("readwrite", (s) => s.delete(photoId));
export const dropAllPhotoDrafts = () => run<void>("readwrite", (s) => s.clear());
