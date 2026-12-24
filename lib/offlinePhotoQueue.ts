import { nextPhotoStamp, newPhotoId } from "@/lib/photoStamp";
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { isGenuinelyOnline } from "./connectivity";
import { compressImage } from "./imageCompress";

// A photo taken or picked while offline. Kept in its own store and its own IndexedDB
// database (separate from offlineQueue.ts's "writes" store) rather than folded in with text
// mutations, since photo blobs are far larger and benefit from being queried and cleaned up
// independently - exactly the reasoning offlineQueue.ts's own comment already gives for
// treating photos as "a genuinely different queue".
type QueuedPhoto = {
  id: string;
  // set only on photos the server has permanently refused (see processPhotoQueue)
  rejected?: { status: number; at: number };
  inspectionId: string;
  itemId?: string;
  fieldId?: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  createdAt: number;
};

interface PhotoQueueDB extends DBSchema {
  photos: {
    key: string;
    value: QueuedPhoto;
  };
  // Photos the server will never accept. Kept (never deleted without the person's say-so), but out of the waiting queue so they
  // are not retried forever and do not keep the "pending sync" banner on.
  rejected: {
    key: string;
    value: QueuedPhoto;
  };
}

let dbPromise: Promise<IDBPDatabase<PhotoQueueDB>> | null = null;

function getDB() {
  if (typeof window === "undefined") {
    // Never called server-side in practice, but keeps this module safe to import from
    // shared code without blowing up during server rendering - same guard as offlineQueue.ts.
    return Promise.reject(new Error("offlinePhotoQueue is client-only"));
  }
  if (!dbPromise) {
    dbPromise = openDB<PhotoQueueDB>("proptmate-offline-photos", 2, {
      upgrade(db, oldVersion) {
        // photos already waiting in version 1 are kept as they are
        if (oldVersion < 1) db.createObjectStore("photos", { keyPath: "id" });
        if (oldVersion < 2) db.createObjectStore("rejected", { keyPath: "id" });
      },
    });
  }
  return dbPromise;
}

export async function queuePhoto(photo: Omit<QueuedPhoto, "id" | "createdAt"> & { capturedAt?: number }): Promise<string> {
  const db = await getDB();
  const { capturedAt, ...rest } = photo;
  // the stamp it was given when it was chosen (see lib/photoStamp.ts); one is made now if it has none
  const entry: QueuedPhoto = { ...rest, id: newPhotoId(), createdAt: typeof capturedAt === "number" && Number.isFinite(capturedAt) ? capturedAt : nextPhotoStamp() };
  await db.put("photos", entry);
  batchTotal++;
  notifyListeners();
  return entry.id;
}

export async function getPhotoQueueCount(): Promise<number> {
  const db = await getDB();
  return db.count("photos");
}

// Photos the server refused for good: how many, and what to do about them. Nothing is ever deleted unless the person chooses to.
export async function getRejectedPhotoCount(): Promise<number> {
  const db = await getDB();
  return db.count("rejected");
}

// Puts the refused photos back in the waiting queue to be sent again (for example if the refusal turns out to be fixed).
export async function retryRejectedPhotos(): Promise<number> {
  const db = await getDB();
  const all = await db.getAll("rejected");
  for (const photo of all) {
    const { rejected: _gone, ...clean } = photo;
    await db.put("photos", clean);
    await db.delete("rejected", photo.id);
  }
  notifyListeners();
  return all.length;
}

// Removes them for good. Only ever called when the person presses Discard.
export async function discardRejectedPhotos(): Promise<number> {
  const db = await getDB();
  const n = await db.count("rejected");
  await db.clear("rejected");
  notifyListeners();
  return n;
}

let isProcessing = false;
let runAgain = false;
// How many photos are being sent right now, and how many finished since this page was opened (for the status pill).
let sendingNow = 0;
let finishedThisSession = 0;
export const getPhotoSendingCount = () => sendingNow;
// "Photo 3 of 7": counted from the first photo of a batch until the queue is empty again, so the person can see real progress.
let batchTotal = 0;
let batchDone = 0;
export const getPhotoBatch = () => ({ done: batchDone, total: batchTotal });
export const getPhotosFinishedCount = () => finishedThisSession;

// The server saying a photo itself is wrong, so sending it again can never help: not a valid request, not found (the inspection
// was deleted, or has since been submitted), too large, not an image, not processable. Anything else (signed out, busy, a
// server error, no connection) is temporary and is tried again.
export const PERMANENT_REFUSALS = new Set([400, 404, 413, 415, 422]);

// Sends every waiting photo, oldest first, one at a time. Every photo is saved on the device BEFORE it is sent (see queuePhoto), so
// closing the app, losing signal or a crash can never lose one: whatever is still waiting is sent the next time the app opens. Each
// photo carries its own id so the server can tell if it already stored it, and a photo is never stored twice.
// A photo added while this is running is picked up straight away (the loop re-reads the queue until nothing new is waiting).
export async function processPhotoQueue(): Promise<{ succeeded: number; failed: number; rejected?: number }> {
  if (isProcessing) {
    runAgain = true;
    return { succeeded: 0, failed: 0 };
  }
  isProcessing = true;
  let succeeded = 0;
  let failed = 0;
  let rejected = 0;
  try {
    if (!(await isGenuinelyOnline())) return { succeeded: 0, failed: 0 };
    const db = await getDB();
    const tried = new Set<string>();
    let stopped = false; // a photo failed for now: nothing after it is sent this run
    do {
      runAgain = false;
      // Strictly one at a time, in the order the photos were taken. If one cannot be sent for now (no signal, a temporary error), the
      // run STOPS there, so a later photo can never be stored before an earlier one that is still waiting.
      const waiting = (await db.getAll("photos")).filter((p) => !tried.has(p.id)).sort((a, b) => a.createdAt - b.createdAt);
      for (const photo of waiting) {
        tried.add(photo.id);
        sendingNow++;
        notifyListeners();
        try {
          const small = await compressImage(photo.blob, photo.fileName);
          const formData = new FormData();
          formData.append("file", new File([small.blob], small.name, { type: small.blob.type || photo.mimeType }));
          formData.append("clientId", photo.id);
          formData.append("capturedAt", String(photo.createdAt)); // the order it was taken in, kept by the server
          if (photo.itemId) formData.append("itemId", photo.itemId);
          if (photo.fieldId) formData.append("fieldId", photo.fieldId);
          if (photo.inspectionId) formData.append("inspectionId", photo.inspectionId);
          const res = await fetch("/api/upload", { method: "POST", body: formData });
          if (!res.ok) {
            if (PERMANENT_REFUSALS.has(res.status)) {
              // keep the photo, but out of the waiting queue: written to the rejected store BEFORE it is removed from this one
              await db.put("rejected", { ...photo, rejected: { status: res.status, at: Date.now() } });
              await db.delete("photos", photo.id);
              batchDone++;
              rejected++;
              continue; // this one can never go; the ones after it still can, in order
            }
            throw new Error(`Upload failed (${res.status})`);
          }
          await db.delete("photos", photo.id);
          batchDone++;
          succeeded++;
          finishedThisSession++;
        } catch {
          // Left in the queue on purpose: still offline, or a temporary error. Dropping it would lose the person's photo.
          failed++;
          stopped = true;
        } finally {
          sendingNow--;
          notifyListeners();
        }
        if (stopped) break;
      }
      if (stopped) break;
    } while (runAgain);
    if ((await db.count("photos")) === 0) { batchTotal = 0; batchDone = 0; }
    notifyListeners();
    return { succeeded, failed, rejected };
  } finally {
    isProcessing = false;
  }
}

// Simple pub/sub so UI components can react to the photo queue changing without polling
// IndexedDB on a timer - same pattern as offlineQueue.ts's own listener set.
type Listener = () => void;
const listeners = new Set<Listener>();

function notifyListeners() {
  listeners.forEach((l) => l());
}

export function subscribeToPhotoQueueChanges(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Auto-sync whenever the browser regains connectivity, same trigger as offlineQueue.ts -
// both fire independently on the same 'online' event, which is fine since each only touches
// its own store.
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    processPhotoQueue();
  });
}
