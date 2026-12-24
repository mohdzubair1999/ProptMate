// Shrinks a big phone photo before it is sent. Runs in the browser only.
// The same as it always was: a photo over 1 MB is shrunk to at most 1920 px on its long side and about 1 MB, trying a lower quality only if
// it is still too big. Falls back to the original file if anything goes wrong, so shrinking never blocks an upload.
//
// MEMORY: a 12-megapixel photo is about 48 MB once opened, and a phone browser that runs out of memory shows a white screen. So (1) only ONE
// photo is ever being shrunk at a time, however many are waiting, and (2) the size is read from the file's first bytes, so the browser can
// open the photo already at 1600 px instead of opening all 12 megapixels and shrinking afterwards.
export const MAX_UPLOAD_BYTES = 1024 * 1024;
export const MAX_DIMENSION_PX = 1920;
export const FIRST_QUALITY = 0.85;
export const QUALITY_STEP = 0.15;
export const LOWEST_QUALITY = 0.5;

// Width and height from the start of a JPEG or PNG file, without opening it. Null if they cannot be found (then the photo is opened normally).
export function readImageSize(bytes: Uint8Array): { w: number; h: number } | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const w = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
    const h = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
    return w > 0 && h > 0 ? { w, h } : null;
  }
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const marker = bytes[i + 1];
    if (marker === 0xff) { i++; continue; } // padding
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; } // markers with no length
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    // a "start of frame" marker holds the size (everything from C0 to CF except C4, C8 and CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const h = (bytes[i + 5] << 8) | bytes[i + 6];
      const w = (bytes[i + 7] << 8) | bytes[i + 8];
      return w > 0 && h > 0 ? { w, h } : null;
    }
    if (len < 2) return null;
    i += 2 + len;
  }
  return null;
}

// One at a time: each waits for the one before it to finish (and a failure never blocks the next).
let chain: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(job: () => Promise<T>): Promise<T> {
  const run = chain.then(job, job);
  chain = run.catch(() => undefined);
  return run;
}

async function openSmall(file: Blob): Promise<ImageBitmap> {
  try {
    const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
    const size = readImageSize(head);
    if (size && Math.max(size.w, size.h) > MAX_DIMENSION_PX) {
      // the longer side comes out at 1920 px whichever way the phone was held (the browser applies the rotation itself)
      const opts: ImageBitmapOptions = size.w >= size.h ? { resizeWidth: MAX_DIMENSION_PX } : { resizeHeight: MAX_DIMENSION_PX };
      return await createImageBitmap(file, { ...opts, resizeQuality: "medium", imageOrientation: "from-image" });
    }
  } catch {
    /* an older browser: open it the normal way below */
  }
  return createImageBitmap(file);
}

export function compressImage(file: Blob, name: string): Promise<{ blob: Blob; name: string }> {
  if (file.size <= MAX_UPLOAD_BYTES) return Promise.resolve({ blob: file, name });
  return oneAtATime(() => shrink(file, name));
}

async function shrink(file: Blob, name: string): Promise<{ blob: Blob; name: string }> {
  try {
    const bitmap = await openSmall(file);
    let { width, height } = bitmap;
    if (width > MAX_DIMENSION_PX || height > MAX_DIMENSION_PX) {
      const scale = MAX_DIMENSION_PX / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) { bitmap.close(); return { blob: file, name }; }
    ctx.fillStyle = "#FFFFFF"; // JPEG has no transparency
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const encode = (q: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", q));
    let quality = FIRST_QUALITY;
    let out: Blob | null = null;
    while (quality >= LOWEST_QUALITY) {
      out = await encode(quality);
      if (out && out.size <= MAX_UPLOAD_BYTES) break;
      quality -= QUALITY_STEP;
    }
    // hand the canvas's memory back straight away (phones are slow to do it on their own)
    canvas.width = 0;
    canvas.height = 0;
    if (!out || out.size >= file.size) return { blob: file, name }; // never make a photo bigger
    return { blob: out, name: name.replace(/\.[^.]+$/, "") + ".jpg" };
  } catch {
    return { blob: file, name };
  }
}
