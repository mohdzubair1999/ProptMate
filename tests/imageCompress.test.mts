import { readFileSync } from "node:fs";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (p: string) => readFileSync(p, "utf8");
const { compressImage, MAX_UPLOAD_BYTES, MAX_DIMENSION_PX, FIRST_QUALITY, QUALITY_STEP, LOWEST_QUALITY } = await import("../lib/imageCompress");

// A pretend browser: the size of an encoded photo depends on the quality asked for.
let encDims: number[][] = [], encodes: number[] = [], canvasW = 0, canvasH = 0, sizeAt: (q: number) => number = () => 400_000, closed = 0, throwOnDecode = false, dims = { width: 4032, height: 3024 };
(globalThis as any).createImageBitmap = async () => { if (throwOnDecode) throw new Error("bad image"); return { ...dims, close: () => closed++ }; };
(globalThis as any).document = { createElement: () => { const c: any = { getContext: () => ({ fillRect() {}, drawImage() {}, set fillStyle(_v: string) {} }), toBlob: (cb: any, _t: string, q: number) => { encodes.push(q); encDims.push([canvasW, canvasH]); cb(new Blob([new Uint8Array(sizeAt(q))], { type: "image/jpeg" })); } }; Object.defineProperty(c, "width", { set: (v) => (canvasW = v), get: () => canvasW }); Object.defineProperty(c, "height", { set: (v) => (canvasH = v), get: () => canvasH }); return c; } };
const photo = (bytes: number) => new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });
const reset = () => { encDims = []; encodes = []; closed = 0; throwOnDecode = false; sizeAt = () => 400_000; dims = { width: 4032, height: 3024 }; };

reset(); const small = photo(MAX_UPLOAD_BYTES);
const r0 = await compressImage(small, "a.jpg");
ok("a photo already small enough is sent untouched, with no encoding at all", r0.blob === small && r0.name === "a.jpg" && encodes.length === 0);

reset(); const big = photo(6_000_000);
const r1 = await compressImage(big, "IMG_0001.HEIC.jpeg");
ok("a 6 MB photo is encoded ONCE at the first quality, scaled to 1920 px on the long edge, and comes out as a jpg", encodes.length === 1 && encodes[0] === FIRST_QUALITY && encDims[0]?.join() === "1920,1440" && r1.blob.size === 400_000 && r1.name === "IMG_0001.HEIC.jpg" && closed === 1, { encodes, encDims, name: r1.name });
ok("a portrait photo is scaled on its long (tall) edge", (() => { reset(); dims = { width: 3024, height: 4032 }; return true; })() && (await compressImage(big, "p.jpg"), encDims[0]?.join() === "1440,1920"), { encDims });
reset(); dims = { width: 1200, height: 900 }; await compressImage(photo(2_000_000), "s.jpg");
ok("a photo already under 1920 px is not enlarged or shrunk", encDims[0]?.join() === "1200,900");
reset(); sizeAt = (q) => (q >= FIRST_QUALITY ? 1_200_000 : 500_000);
const r2 = await compressImage(big, "x.jpg");
ok("only if the first encode is still over 1 MB does it try again, a step lower (as it always did)", encodes.length === 2 && encodes[0] === FIRST_QUALITY && Math.abs(encodes[1] - (FIRST_QUALITY - QUALITY_STEP)) < 1e-9 && r2.blob.size === 500_000, encodes);
reset(); sizeAt = () => 7_000_000;
const r3 = await compressImage(photo(6_000_000), "y.jpg");
ok("it never makes a photo bigger: the original is sent if encoding did not help", r3.blob.size === 6_000_000 && r3.name === "y.jpg");
reset(); throwOnDecode = true;
const r4 = await compressImage(big, "z.jpg");
ok("an image the browser cannot read is passed through as it is, never blocking the upload", r4.blob === big && r4.name === "z.jpg");
ok("the settings are the original ones: 1920 px, 1 MB, starting at quality 0.85 and stepping down to 0.5", MAX_DIMENSION_PX === 1920 && MAX_UPLOAD_BYTES === 1024 * 1024 && FIRST_QUALITY === 0.85 && QUALITY_STEP === 0.15 && LOWEST_QUALITY === 0.5);

// ---- memory protection ----
const { readImageSize } = await import("../lib/imageCompress");
const jpeg = (w: number, h: number, extraSegment = 0) => { const seg = extraSegment ? [0xff, 0xe1, (extraSegment + 2) >> 8, (extraSegment + 2) & 255, ...new Array(extraSegment).fill(0)] : []; return new Uint8Array([0xff, 0xd8, ...seg, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]); };
const png = (w: number, h: number) => { const b = new Uint8Array(33); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]); b.set([w >>> 24, (w >> 16) & 255, (w >> 8) & 255, w & 255, h >>> 24, (h >> 16) & 255, (h >> 8) & 255, h & 255], 16); return b; };
ok("the size is read from the first bytes of a JPEG, even after a big metadata block, and from a PNG", JSON.stringify(readImageSize(jpeg(4032, 3024))) === '{"w":4032,"h":3024}' && JSON.stringify(readImageSize(jpeg(3024, 4032, 20000))) === '{"w":3024,"h":4032}' && JSON.stringify(readImageSize(png(1200, 800))) === '{"w":1200,"h":800}');
ok("anything that is not a readable photo header gives no size (and the photo is opened the normal way)", readImageSize(new Uint8Array([1, 2, 3])) === null && readImageSize(new Uint8Array(0)) === null && readImageSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 2])) === null && readImageSize(new Uint8Array(40)) === null);
const openedWith: any[] = [];
(globalThis as any).createImageBitmap = async (_f: any, o?: any) => { openedWith.push(o ?? null); return { width: o?.resizeWidth ? 1920 : o?.resizeHeight ? 1440 : 4032, height: o?.resizeWidth ? 1440 : o?.resizeHeight ? 1920 : 3024, close() {} }; };
reset();
const realJpeg = (w: number, h: number) => { const head = jpeg(w, h); const body = new Uint8Array(3_000_000); body.set(head); return new Blob([body], { type: "image/jpeg" }); };
await compressImage(realJpeg(4032, 3024), "land.jpg"); await compressImage(realJpeg(3024, 4032), "port.jpg");
ok("a big photo is opened already at 1920 px on its long side (landscape by width, portrait by height) so the phone never holds all 12 megapixels", openedWith[0]?.resizeWidth === 1920 && openedWith[0]?.imageOrientation === "from-image" && openedWith[1]?.resizeHeight === 1920 && !openedWith[1]?.resizeWidth, openedWith);
openedWith.length = 0; await compressImage(realJpeg(1800, 1200), "mid.jpg");
ok("a photo already within 1920 px is opened normally, not resized on opening", openedWith[0] === null, openedWith);
// one at a time
let active = 0, peakActive = 0;
(globalThis as any).createImageBitmap = async () => { active++; peakActive = Math.max(peakActive, active); await new Promise((r) => setTimeout(r, 20)); active--; return { width: 4032, height: 3024, close() {} }; };
reset();
await Promise.all([1, 2, 3, 4, 5].map((i) => compressImage(photo(5_000_000 + i), `m${i}.jpg`)));
ok("however many photos are waiting, only ONE is being shrunk at any moment (memory)", peakActive === 1, peakActive);
let calls = 0;
(globalThis as any).createImageBitmap = async () => { calls++; if (calls === 1) throw new Error("boom"); return { width: 800, height: 600, close() {} }; };
const [bad, good2] = await Promise.all([compressImage(photo(5_000_000), "bad.jpg"), compressImage(photo(5_000_001), "ok.jpg")]);
ok("one photo failing never blocks the next in line", bad.name === "bad.jpg" && good2.name === "ok.jpg" && calls >= 2);

const route = rd("app/api/upload/route.ts");
ok("the server checks the rate limit while the photo is still arriving (not before), and still refuses when limited", /const \[limited, formData\] = await Promise\.all\(\[limitedPending, req\.formData\(\)\]\)/.test(route) && /if \(limited\) return limited/.test(route));
const ind = rd("components/OfflineSyncIndicator.tsx");
ok("the status pill shows real progress for several photos: 'Uploading photos: 3 of 7'", /Uploading photos: \$\{Math\.min\(batch\.done \+ 1, batch\.total\)\} of \$\{batch\.total\}/.test(ind));
console.log(`imageCompress: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
