// Page count of a PDF, and a smaller PDF holding only some of its pages. Server side. Anything that cannot be opened gives null, so the caller can fall back to reading the whole file.
import { PDFDocument } from "pdf-lib";

export async function countPages(buf: Buffer): Promise<number | null> {
  try {
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
    const n = doc.getPageCount();
    return n > 0 ? n : null;
  } catch {
    return null;
  }
}

// pages from..to, 1-based and inclusive
export async function slicePdf(buf: Buffer, from: number, to: number): Promise<Buffer | null> {
  try {
    const src = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
    const total = src.getPageCount();
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || from > total) return null;
    const out = await PDFDocument.create();
    const idx = Array.from({ length: Math.min(to, total) - from + 1 }, (_, i) => from - 1 + i);
    const pages = await out.copyPages(src, idx);
    pages.forEach((p) => out.addPage(p));
    return Buffer.from(await out.save());
  } catch {
    return null;
  }
}
