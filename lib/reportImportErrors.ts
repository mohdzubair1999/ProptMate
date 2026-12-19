// Plain-language reasons for a failed report upload. The old message was always "Couldn't read this report", whatever went wrong, so
// nobody could tell a too-big file from a slow one from a bad connection.

// A failing server often answers with a web page or plain text instead of data. That must never crash the screen.
export async function readJsonSafely(res: { text(): Promise<string> }): Promise<any | null> {
  try {
    const t = await res.text();
    return t ? JSON.parse(t) : null;
  } catch {
    return null;
  }
}

export function readFailureMessage(status: number, serverMessage?: unknown): string {
  const msg = typeof serverMessage === "string" ? serverMessage.trim() : "";
  if (status === 401) return "You've been signed out. Please sign in again, then upload the report.";
  if (status === 429) return "That's a lot of reports in a short time. Please wait a few minutes and try again.";
  if (status === 504 || status === 408) return "Reading this report took too long. Try again, or upload fewer pages (for example the rooms section only).";
  if (status === 413) return "That file is too large to read. The limit is 20 MB.";
  // Our own messages are already plain sentences (too large, not a PDF or photo, couldn't fetch): show them as they are.
  if (msg && msg.length <= 160 && !/^<|^\{/.test(msg)) return msg;
  if (status >= 500 || status === 0) return "Reading this report didn't finish. This can happen with a very long report. Please try again, or upload fewer pages.";
  return "Couldn't read this report. Please try again.";
}

export function uploadFailureMessage(err: unknown): string {
  const m = err instanceof Error ? err.message : "";
  if (/not allowed|forbidden|content.?type|allowed/i.test(m)) return "That file type isn't accepted. Please upload a PDF, or JPG or PNG photos.";
  if (/size|too large|maximum/i.test(m)) return "That file is too large. The limit is 20 MB.";
  if (/401|authenticated|sign/i.test(m)) return "You've been signed out. Please sign in again, then upload the report.";
  return "The upload didn't go through. Please check your connection and try again.";
}

// A safe file name for the storage path: letters, digits and hyphens, never a folder or an odd character.
export function safeUploadName(name: unknown): string {
  const raw = typeof name === "string" ? name : "";
  const ext = (raw.match(/\.([A-Za-z0-9]{2,5})$/)?.[1] || "pdf").toLowerCase();
  const base = raw.replace(/\.[A-Za-z0-9]{1,6}$/, "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${Date.now()}-${base || "report"}.${ext}`;
}
