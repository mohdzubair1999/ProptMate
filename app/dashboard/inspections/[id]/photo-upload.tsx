"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { queuePhoto } from "@/lib/offlinePhotoQueue";
import { compressImage } from "@/lib/imageCompress";
import { createSerialRunner } from "@/lib/serialRunner";
import { isGenuinelyOnline } from "@/lib/connectivity";
import { checkPhotoFile } from "@/lib/photoQualityBrowser";
import { reviewBatch, type PhotoCheck, type PhotoIssue } from "@/lib/photoQuality";

export default function PhotoUpload({ itemId, fieldId, inspectionId }: { itemId?: string; fieldId?: string; inspectionId?: string }) {
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const libraryInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState("");
  const [queuedCount, setQueuedCount] = useState(0);
  // Photos that look unclear are held here until the person chooses; nothing is ever dropped without their say-so.
  const [checking, setChecking] = useState<{ done: number; total: number } | null>(null);
  const [review, setReview] = useState<{ files: File[]; flagged: { file: File; issues: PhotoIssue[]; url: string }[]; hashOf: Map<File, string | null> } | null>(null);
  const reviewRef = useRef(review);
  reviewRef.current = review;
  // Fingerprints of photos actually KEPT, so a later repeat of the same shot can be noticed. A photo the person threw away is
  // deliberately not remembered: a retake of a discarded photo is the whole point and must never be called a duplicate.
  const recentHashes = useRef<string[]>([]);
  const remember = (files: File[], hashOf: Map<File, string | null>) => {
    for (const f of files) {
      const h = hashOf.get(f);
      if (h) recentHashes.current = [...recentHashes.current, h].slice(-60);
    }
  };

  const closeReview = () => {
    reviewRef.current?.flagged.forEach((f) => URL.revokeObjectURL(f.url));
    setReview(null);
  };

  // Every picked photo is checked first (in the browser: instant, free, works offline). Clear photos go straight to upload,
  // exactly as before. If something looks wrong the person is asked; and if the check itself fails, the photos just upload.
  // ORDER: every pick, and every upload, waits for the one before it. Without this, a quick second photo (taking photos one after another
  // on a slow connection) could start, or finish its quality check, before the first and be stored ahead of it.
  const runners = useRef<{ pick: ReturnType<typeof createSerialRunner>; send: ReturnType<typeof createSerialRunner> } | null>(null);
  if (!runners.current) runners.current = { pick: createSerialRunner(), send: createSerialRunner() };
  const onPicked = (picked: File[]) => runners.current!.pick(() => handlePicked(picked));
  const uploadFiles = (files: File[]) => runners.current!.send(() => sendInOrder(files));
  const handlePicked = async (picked: File[]) => {
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (libraryInputRef.current) libraryInputRef.current.value = "";
    if (picked.length === 0) return;
    setChecking({ done: 0, total: picked.length });
    let checks: PhotoCheck[] = [];
    try {
      for (const f of picked) {
        checks.push(await checkPhotoFile(f));
        setChecking({ done: checks.length, total: picked.length });
      }
    } catch {
      checks = [];
    }
    setChecking(null);
    if (checks.length !== picked.length) {
      await uploadFiles(picked);
      return;
    }
    const hashOf = new Map<File, string | null>(picked.map((f, i) => [f, checks[i].hash]));
    // compared with the photos already kept, and with any still waiting for a decision
    const held = [...(reviewRef.current?.hashOf.values() ?? [])].filter((h): h is string => !!h);
    const issuesPer = reviewBatch(checks, [...recentHashes.current, ...held]);
    const flagged = picked.map((file, i) => ({ file, issues: issuesPer[i] })).filter((x) => x.issues.length > 0);
    if (flagged.length === 0) {
      remember(picked, hashOf);
      await uploadFiles(picked); // a decision about OTHER held photos is left exactly as it was
      return;
    }
    const withUrls = flagged.map((f) => ({ ...f, url: URL.createObjectURL(f.file) }));
    // If a warning is already open, the new photos join it: nothing that is being held is ever swapped out or lost.
    setReview((prev) => (prev ? { files: [...prev.files, ...picked], flagged: [...prev.flagged, ...withUrls], hashOf: new Map([...prev.hashOf, ...hashOf]) } : { files: picked, flagged: withUrls, hashOf }));
  };

  // Photos are sent one at a time, in the order they were chosen, straight to the server. Only when there is no connection is a photo kept
  // on the device (see lib/offlinePhotoQueue.ts) and sent later, also in order.
  const sendInOrder = async (files: File[]) => {
    if (files.length === 0) return;

    setUploading(true);
    setError("");
    setQueuedCount(0);
    setProgress({ done: 0, total: files.length });

    let failures = 0;
    let queued = 0;
    let lastErrorMessage = "";

    // Upload one at a time rather than in parallel — keeps things predictable on a
    // mobile connection and avoids hammering the server with many simultaneous uploads.
    for (const file of files) {
      const small = await compressImage(file, file.name);
      const compressed = new File([small.blob], small.name, { type: small.blob.type || file.type || "image/jpeg" });

      const queueLocally = async () => {
        await queuePhoto({
          inspectionId: inspectionId || "",
          itemId,
          fieldId,
          blob: compressed,
          fileName: compressed.name,
          mimeType: compressed.type || "image/jpeg",
        });
        queued++;
      };

      // Checked before attempting anything - queuing immediately when offline avoids a
      // network call that can only fail ambiguously, the same pattern already established
      // for the offline queue (see lib/offlineQueue.ts and lib/offlinePhotoQueue.ts).
      if (!(await isGenuinelyOnline())) {
        await queueLocally();
        setProgress((p) => ({ ...p, done: p.done + 1 }));
        continue;
      }

      const formData = new FormData();
      formData.append("file", compressed);
      if (itemId) formData.append("itemId", itemId);
      if (fieldId) formData.append("fieldId", fieldId);
      if (inspectionId) formData.append("inspectionId", inspectionId);

      try {
        const res = await fetch("/api/upload", { method: "POST", body: formData });
        if (!res.ok) {
          failures++;
          try {
            const data = await res.json();
            if (data?.error) lastErrorMessage = data.error;
          } catch {}
        }
      } catch {
        // The connectivity check above passed, but the actual request still failed - could
        // still be a genuine, real connectivity drop in the brief window since that check,
        // so re-confirm before deciding this was a real failure rather than losing the photo.
        if (!(await isGenuinelyOnline())) {
          await queueLocally();
        } else {
          failures++;
        }
      }

      setProgress((p) => ({ ...p, done: p.done + 1 }));
    }

    setQueuedCount(queued);
    setUploading(false);
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (libraryInputRef.current) libraryInputRef.current.value = "";

    if (failures > 0) {
      const base = failures === files.length ? "Upload failed" : `${failures} of ${files.length} photos failed to upload`;
      setError(lastErrorMessage ? `${base} — ${lastErrorMessage}` : `${base} — try again`);
    }

    const uploadedNow = files.length - failures - queued;
    if (uploadedNow > 0) router.refresh(); // nothing new server-side to fetch otherwise
  };

  return (
    <div className="mt-2">
      <div className="flex items-center gap-2 flex-wrap">
        {/* Opens the device camera directly — single shot each time, most reliable across
            iOS/Android when paired with the capture attribute alone (no multiple). */}
        <button
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          disabled={uploading || !!checking}
          className="text-xs px-3 py-1.5 rounded-full bg-ink text-white hover:bg-signal transition-colors disabled:opacity-50 flex items-center gap-1.5"
        >
          📷 Take photo
        </button>
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => onPicked(Array.from(e.target.files || []))}
          disabled={uploading || !!checking}
          className="hidden"
        />

        {/* Standard gallery picker — supports multi-select, no capture attribute so it
            doesn't fight with the camera behavior above. */}
        <button
          type="button"
          onClick={() => libraryInputRef.current?.click()}
          disabled={uploading || !!checking}
          className="text-xs px-3 py-1.5 rounded-full border border-line text-ink hover:border-ink transition-colors disabled:opacity-50"
        >
          🖼 Choose from library
        </button>
        <input
          ref={libraryInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => onPicked(Array.from(e.target.files || []))}
          disabled={uploading || !!checking}
          className="hidden"
        />
      </div>

      {checking && <p className="text-xs text-slate mt-1">{checking.total > 1 ? `Checking photos (${checking.done} of ${checking.total})…` : "Checking photos…"}</p>}
      {review && (
        <div role="alert" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900 max-w-md" data-testid="photo-review">
          <p className="font-semibold">
            ⚠ {review.flagged.length === 1 ? "This photo may" : `${review.flagged.length} photos may`} not be clear enough to use as evidence
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {review.flagged.map((f, i) => (
              <li key={i} className="flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt="" className="w-10 h-10 rounded object-cover border border-amber-200" />
                <span>{f.issues.map((x) => x.message).join("; ")}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const { files, hashOf } = review;
                remember(files, hashOf);
                closeReview();
                void uploadFiles(files);
              }}
              className="px-3 py-1 rounded-full bg-ink text-white hover:bg-signal transition-colors"
            >
              {review.files.length === 1 ? "Use it anyway" : "Upload all anyway"}
            </button>
            <button
              type="button"
              onClick={() => {
                const flaggedFiles = new Set(review.flagged.map((f) => f.file));
                const keep = review.files.filter((f) => !flaggedFiles.has(f));
                remember(keep, review.hashOf);
                closeReview();
                void uploadFiles(keep);
              }}
              className="px-3 py-1 rounded-full border border-amber-300 hover:border-amber-600 transition-colors"
            >
              {review.files.length === 1 ? "Skip it (retake)" : "Skip the unclear ones"}
            </button>
          </div>
        </div>
      )}
      {uploading && (
        <p className="text-xs text-slate mt-1">
          Uploading {progress.done + 1} of {progress.total}…
        </p>
      )}
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      {queuedCount > 0 && (
        <p className="text-xs text-amber-700 mt-1">
          📴 {queuedCount === 1 ? "1 photo" : `${queuedCount} photos`} saved on this device — will upload automatically once you're back online.
        </p>
      )}
    </div>
  );
}
