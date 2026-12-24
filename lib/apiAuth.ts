import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { hashKey, readKey } from "@/lib/apiKeys";

export const API_PER_MINUTE = 60;

// Checks the key and the rate limit for a /api/v1 request. Returns the company the key belongs to, or the response to send back.
// Every endpoint filters by this companyId, so a key can only ever see its own company's data.
export async function authenticateApi(req: Request): Promise<{ companyId: string; keyId: string } | { error: NextResponse }> {
  const fail = (status: number, message: string, extra?: HeadersInit) => ({ error: NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store", ...extra } }) });
  // a wrong-key flood from one address is slowed down before any lookup
  const ip = await checkRateLimit(`apiv1:ip:${getClientIp(req)}`, 300, 1).catch(() => ({ allowed: true as boolean, retryAfterSeconds: undefined }));
  if (!ip.allowed) return fail(429, "Too many requests.", { "Retry-After": String(ip.retryAfterSeconds ?? 60) });
  const key = readKey(req.headers);
  if (!key) return fail(401, "Send your API key as 'Authorization: Bearer pm_live_...'.");
  const row = await prisma.apiKey.findUnique({ where: { keyHash: hashKey(key) }, select: { id: true, companyId: true, revokedAt: true } });
  if (!row || row.revokedAt) return fail(401, "This API key is not valid.");
  const rl = await checkRateLimit(`apiv1:key:${row.id}`, API_PER_MINUTE, 1).catch(() => ({ allowed: true as boolean, retryAfterSeconds: undefined }));
  if (!rl.allowed) return fail(429, `Limit is ${API_PER_MINUTE} requests a minute.`, { "Retry-After": String(rl.retryAfterSeconds ?? 60) });
  // best effort: remembering when a key was last used must never break a request
  prisma.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return { companyId: row.companyId, keyId: row.id };
}

export function apiJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
