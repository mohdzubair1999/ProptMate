// A council's OWN list of what to send with an HMO licence application. There is no national list, so it is read from the council's own web page:
// GOV.UK's "apply for this licence" page hands on to the council's application page; that page (and its best "documents" or "how to apply" page) is
// read by the AI, which copies the documents the council says it needs. Everything the AI returns is cleaned and checked here before it is kept, and
// the person always sees where it came from.
import { fetchPublicText } from "@/lib/safeFetch";
import { guardAiText, withUntrusted } from "@/lib/aiOutputGuard";
import { aiFetch } from "@/lib/aiHttp";

export type CouncilGuide = { pageUrl: string; applyUrl: string | null; fee: string | null; documents: { label: string; note?: string }[] };

// "London Borough of Camden" -> camden; "Milton Keynes City Council" -> milton-keynes. A few spellings are tried: GOV.UK's own names are not always the council's.
export function councilSlugs(name: string): string[] {
  const base = name.toLowerCase().replace(/&/g, " and ").replace(/['’.]/g, "")
    .replace(/\b(london borough of|royal borough of|borough of|city of|county borough council|metropolitan borough council|borough council|district council|city council|county council|council|metropolitan|unitary authority|the)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
  if (!base) return [];
  const dash = base.replace(/ /g, "-");
  const out = [dash];
  if (/ and /.test(` ${base} `)) out.push(base.replace(/ and /g, "-and-").replace(/ /g, "-"));
  const first = base.split(" ")[0];
  if (first && first !== base.replace(/ /g, "")) out.push(first);
  return [...new Set(out)].slice(0, 3);
}

export const govukHandoffUrls = (slug: string) => [
  `https://www.gov.uk/apply-for-a-licence/house-in-multiple-occupation-licence/${slug}/apply-1`,
  `https://www.gov.uk/apply-for-a-licence/house-in-multiple-occupation-licence/${slug}/apply-2`,
];

// The council web address a GOV.UK hand-over page points at (the first https address that is not GOV.UK itself).
export function handoffTarget(page: string): string | null {
  for (const m of page.matchAll(/https:\/\/[^\s"'<>)\]]+/gi)) {
    const raw = m[0].replace(/[.,;]+$/, "");
    try {
      const u = new URL(raw);
      if (/^(www\.)?gov\.uk$/i.test(u.hostname) || /^(www\.)?nationalarchives\.gov\.uk$/i.test(u.hostname)) continue; // GOV.UK itself; council sites such as milton-keynes.gov.uk are fine
      u.hash = "";
      return u.toString();
    } catch { /* next */ }
  }
  return null;
}

export const htmlToText = (html: string, max = 24000) =>
  html.replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, " ").replace(/<(br|\/p|\/li|\/h\d|\/tr|\/div)\s*>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&pound;/g, "£").replace(/&#?\w+;/g, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, max);

export type PageLink = { url: string; text: string };
const WANT = /document|checklist|check list|supporting|what you need|what to send|how to apply|apply|application|requirement|evidence/i;
const AVOID = /privacy|cookie|login|log in|sign in|facebook|twitter|contact us|accessib|\.(png|jpe?g|gif|zip)(\?|$)/i;

// Links on the council page worth showing the AI (and worth offering as the "apply" button). Same council site only, https only.
export function pageLinks(html: string, pageUrl: string, max = 12): PageLink[] {
  const found = new Map<string, PageLink>();
  let host = "";
  try { host = new URL(pageUrl).hostname.replace(/^www\./, ""); } catch { return []; }
  for (const m of html.matchAll(/<a\b[^>]*?href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    let u: URL;
    try { u = new URL(m[2].replace(/&amp;/g, "&").trim(), pageUrl); } catch { continue; }
    if (u.protocol !== "https:") continue;
    const text = m[3].replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!text || AVOID.test(`${text} ${u.pathname}`) || !WANT.test(`${text} ${u.pathname}`)) continue;
    if (u.hostname.replace(/^www\./, "") !== host && !/\.(gov\.uk)$/i.test(u.hostname)) continue;
    u.hash = "";
    if (!found.has(u.href)) found.set(u.href, { url: u.href, text });
  }
  return [...found.values()].slice(0, max);
}

const clean = (v: unknown, n: number) => guardAiText(typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, n);

// Checks what the AI returned. Documents are short plain labels; the apply link must be one of the links that were shown to it (by number), never an address it made up.
export function sanitizeGuide(raw: any, links: PageLink[], pageUrl: string): CouncilGuide | null {
  const list = Array.isArray(raw?.documents) ? raw.documents : [];
  const docs: { label: string; note?: string }[] = [];
  for (const d of list.slice(0, 30)) {
    const label = clean(typeof d === "string" ? d : d?.label, 140);
    if (label.length < 4) continue;
    const note = typeof d === "object" ? clean(d?.note, 200) : "";
    if (!docs.some((x) => x.label.toLowerCase() === label.toLowerCase())) docs.push(note ? { label, note } : { label });
  }
  if (docs.length < 3) return null;
  const idx = Number.isInteger(raw?.applyLink) ? raw.applyLink : -1;
  const fee = clean(raw?.fee, 160);
  return { pageUrl, applyUrl: idx >= 0 && idx < links.length ? links[idx].url : null, fee: fee || null, documents: docs };
}

export const GUIDE_PROMPT =
  "You read a UK council's web page about applying for a House in Multiple Occupation (HMO) licence and list the documents and evidence the council says an applicant must send or have ready. " +
  'Return ONLY JSON in this shape: {"documents":[{"label":"short name of the document","note":"one short detail the page gives, such as how recent it must be, or empty"}],"fee":"the fee wording the page gives, or empty","applyLink":number or null} . ' +
  "Copy only what the page says. Never guess, complete from general knowledge, or add items it does not mention. One entry per document. Do not include people's names or contact details. " +
  "applyLink is the NUMBER of the link, from the numbered list supplied, that starts the application or opens the application form; null if none fits. " +
  'If the page does not list what to send, return {"documents":[],"fee":"","applyLink":null}.';

type Deps = { fetchText?: typeof fetchPublicText; apiKey?: string; fetchImpl?: typeof fetch };

export async function buildCouncilGuide(council: string, deps: Deps = {}): Promise<{ ok: true; guide: CouncilGuide } | { ok: false; error: string }> {
  const getText = deps.fetchText ?? fetchPublicText;
  const apiKey = deps.apiKey ?? process.env.ANTHROPIC_API_KEY ?? "";
  if (!apiKey) return { ok: false, error: "not set up" };
  let target: string | null = null;
  for (const slug of councilSlugs(council)) {
    for (const u of govukHandoffUrls(slug)) {
      const r = await getText(u, fetch, 400_000);
      if (!r.ok) continue;
      target = handoffTarget(r.text);
      if (target) break;
    }
    if (target) break;
  }
  if (!target) return { ok: false, error: "no hand-over page" };
  const first = await getText(target, fetch, 2_000_000);
  if (!first.ok) return { ok: false, error: "council page unreachable" };
  let text = htmlToText(first.text), links = pageLinks(first.text, target);
  // one more page from the same site if it looks like the documents / how-to-apply page
  const more = links.find((l) => /document|checklist|supporting|what you need|what to send|how to apply/i.test(l.text) && l.url !== target);
  if (more) {
    const r2 = await getText(more.url, fetch, 2_000_000);
    if (r2.ok) { text = `${text}\n\n--- next page ---\n${htmlToText(r2.text)}`.slice(0, 40000); links = [...links, ...pageLinks(r2.text, more.url)].slice(0, 16); }
  }
  if (text.length < 200) return { ok: false, error: "council page has no readable text" };
  try {
    const res = await aiFetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 2500,
        system: withUntrusted(GUIDE_PROMPT),
        messages: [{ role: "user", content: `Council page text:\n\n${text}\n\nNumbered links on the page:\n${links.map((l, i) => `${i}: ${l.text}`).join("\n")}` }],
      }),
    }, { label: "Read council licence application page", budgetMs: 40000, fetchImpl: deps.fetchImpl });
    if (!res.ok) return { ok: false, error: "ai unavailable" };
    const data = await res.json();
    const out = data.content?.find((c: any) => c.type === "text")?.text ?? "";
    let parsed: any;
    try { parsed = JSON.parse(out.replace(/```json|```/g, "").trim()); } catch { return { ok: false, error: "unreadable answer" }; }
    const guide = sanitizeGuide(parsed, links, target);
    return guide ? { ok: true, guide } : { ok: false, error: "page lists no documents" };
  } catch {
    return { ok: false, error: "ai unavailable" };
  }
}
