// Sends a batch of photos quickly WITHOUT losing their order.
//  - Shrinking a photo is the memory-heavy step, so it is done ONE at a time, in order (prepare).
//  - Sending is the slow step (the phone's connection), so up to `concurrency` photos are on their way at once, and the next photo is being
//    shrunk while they travel.
//  - Order does not depend on which send finishes first: each photo carries the stamp it was given when chosen (lib/photoStamp.ts), and is
//    sorted by that stamp everywhere it is shown.
// Results come back in the order the photos were given, whatever order they finished in. Nothing is ever skipped: a photo that fails is reported, not dropped.

export type SendOutcome = "sent" | "queued" | "failed";
export type SendResult = { outcome: SendOutcome; error?: string };

export async function sendBatch<P>(
  count: number,
  o: {
    prepare: (index: number) => Promise<P>; // shrink photo #index (called one at a time, in order)
    send: (prepared: P, index: number) => Promise<SendResult>; // upload or queue it; must not throw (a throw counts as failed)
    onStart?: (index: number) => void; // photo #index has left the queue and is being sent
    onDone?: (index: number, r: SendResult) => void;
    concurrency?: number;
  },
): Promise<SendResult[]> {
  const limit = Math.max(1, Math.min(o.concurrency ?? 3, 6));
  const results: SendResult[] = new Array(count);
  const inFlight = new Set<Promise<void>>();
  for (let i = 0; i < count; i++) {
    let prepared: P;
    try {
      prepared = await o.prepare(i);
    } catch (e) {
      results[i] = { outcome: "failed", error: e instanceof Error ? e.message : "could not prepare photo" };
      o.onDone?.(i, results[i]);
      continue;
    }
    while (inFlight.size >= limit) await Promise.race(inFlight);
    const idx = i;
    const p: Promise<void> = (async () => {
      o.onStart?.(idx);
      try { results[idx] = await o.send(prepared, idx); } catch (e) { results[idx] = { outcome: "failed", error: e instanceof Error ? e.message : "upload failed" }; }
      o.onDone?.(idx, results[idx]);
    })().finally(() => { inFlight.delete(p); });
    inFlight.add(p);
  }
  await Promise.all(inFlight);
  return results;
}

// True for a failure worth one more try (the connection dropped, or the server had a hiccup). A refusal (too big, not allowed) is final.
export const isTransientStatus = (status: number) => status === 408 || status === 429 || status >= 500;
