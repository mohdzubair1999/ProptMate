import { createHash, randomBytes } from "node:crypto";

// API keys for the read-only public API. Only the SHA-256 of a key is stored. Keys are long random strings, so a plain fast hash is right here
// (there is nothing to guess, unlike a password).
export const KEY_PREFIX = "pm_live_";
export const MAX_KEYS_PER_COMPANY = 10;

export function hashKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

export function makeKey(): { key: string; prefix: string; keyHash: string } {
  const key = KEY_PREFIX + randomBytes(32).toString("base64url");
  return { key, prefix: key.slice(0, KEY_PREFIX.length + 6), keyHash: hashKey(key) };
}

// Pulls the key out of "Authorization: Bearer pm_live_..." (or an x-api-key header). Anything else is no key.
export function readKey(headers: { get(name: string): string | null }): string | null {
  const auth = headers.get("authorization");
  let k: string | null = null;
  if (auth && /^Bearer\s+/i.test(auth)) k = auth.replace(/^Bearer\s+/i, "").trim();
  else k = headers.get("x-api-key")?.trim() || null;
  if (!k || !k.startsWith(KEY_PREFIX) || k.length < KEY_PREFIX.length + 20 || k.length > 200) return null;
  return k;
}

// paging helpers shared by the endpoints
export function pageSize(raw: string | null, def = 50, max = 100): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, max) : def;
}
