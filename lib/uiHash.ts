import { createHash } from "node:crypto";

// server only: the key a translated text is saved under
export function hashText(t: string): string { return createHash("sha256").update(t, "utf8").digest("hex").slice(0, 32); }
