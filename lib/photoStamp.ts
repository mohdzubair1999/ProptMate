// One clock for "when was this photo chosen". Every photo gets its stamp THE MOMENT it is chosen, in the order chosen, and each stamp is later
// than the one before it. The stamp travels with the photo (to the server, or into the offline queue) and is what the photo is sorted by
// everywhere. So the order of a batch is fixed at the instant it is picked and does not depend on which upload happens to finish first.
let last = 0;
export function nextPhotoStamp(now: () => number = Date.now): number {
  last = Math.max(now(), last + 1);
  return last;
}
// For tests only: start again from nothing.
export const _resetPhotoStamp = () => { last = 0; };

// A random id for a photo. crypto.randomUUID only exists on secure (https) pages in newer browsers; this never throws.
export function newPhotoId(): string {
  const c: Crypto | undefined = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
