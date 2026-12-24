import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { aiRateLimit } from "@/lib/aiGuard";
import { aiFetch } from "@/lib/aiHttp";
import { recordAiUsage } from "@/lib/aiUsage";
import { withUntrusted } from "@/lib/aiOutputGuard";
import { languageFor, parseTranslation } from "@/lib/translateReport";
import { selectStrings, uiTranslateSystemPrompt } from "@/lib/uiAutoTranslate";
import { hashText } from "@/lib/uiHash";

export const maxDuration = 60;

// POST { language, strings: [...] } -> { translations: [...] } in the same order. Texts already translated for this company and language come from
// the saved copy; only new ones go to the model.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const companyId = (session.user as any).companyId as string | null;
  if (!companyId) return NextResponse.json({ error: "No company" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const lang = languageFor(body?.language);
  const strings = selectStrings(body?.strings);
  if (!lang || !strings) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const hashes = strings.map(hashText);
  const saved = await prisma.uiTranslation.findMany({ where: { companyId, lang: lang.code, hash: { in: hashes } }, select: { hash: true, text: true } });
  const have = new Map(saved.map((r) => [r.hash, r.text]));
  const missing = [...new Set(hashes.filter((h) => !have.has(h)))];
  if (missing.length) {
    const limited = await aiRateLimit(session, "ui-translate", { max: 40, windowMin: 15, companyDaily: 600, usage: "ui-translate" });
    if (limited) return limited;
    if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "Translation isn't configured yet" }, { status: 503 });
    const source = missing.map((h) => strings[hashes.indexOf(h)]);
    let out: string[] | null = null;
    for (let attempt = 0; attempt < 2 && !out; attempt++) {
      const res = await aiFetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY as string, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 6000, system: withUntrusted(uiTranslateSystemPrompt(lang.name)), messages: [{ role: "user", content: JSON.stringify(source) }] }),
      }, { label: "UiTranslate", budgetMs: 45000 }).catch(() => null);
      if (!res || !res.ok) continue;
      out = parseTranslation((await res.json().catch(() => null))?.content?.[0]?.text, source.length);
    }
    if (!out) return NextResponse.json({ error: "The translation didn't come back. Try again." }, { status: 502 });
    await prisma.uiTranslation.createMany({ data: missing.map((h, i) => ({ companyId, lang: lang.code, hash: h, text: out![i].slice(0, 1200) })), skipDuplicates: true });
    missing.forEach((h, i) => have.set(h, out![i]));
    await recordAiUsage(companyId, "ui-translate", 1);
  }
  return NextResponse.json({ translations: hashes.map((h, i) => have.get(h) ?? strings[i]) }, { headers: { "Cache-Control": "no-store" } });
}
