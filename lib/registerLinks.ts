// Councils publish their register on an ordinary web page, with a link to a PDF, CSV or Excel file. Given that page, this finds the link that
// is most likely the register, so a person can paste the council's PAGE address instead of hunting for the file's address (which often changes).

export type RegisterLink = { url: string; text: string; score: number };

export const looksLikeHtml = (text: string) => /^\s*(<!doctype html|<html|<head|<body)/i.test(text.slice(0, 600)) || (/<a\s[^>]*href=/i.test(text.slice(0, 20000)) && !/^\s*[\w"'(),]+[,;\t]/.test(text.slice(0, 200)));

const strip = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, 200);

export function findRegisterLinks(html: string, pageUrl: string): RegisterLink[] {
  const found = new Map<string, RegisterLink>();
  for (const m of html.matchAll(/<a\b[^>]*?href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    let url: URL;
    try { url = new URL(m[2].replace(/&amp;/g, "&").trim(), pageUrl); } catch { continue; }
    if (url.protocol !== "https:") continue;
    const text = strip(m[3]), hay = `${text} ${decodeURIComponent(url.pathname)}`.toLowerCase();
    const ext = /\.(csv|xlsx|pdf)(\?|$)/i.exec(url.pathname + url.search)?.[1]?.toLowerCase();
    let score = 0;
    if (ext === "csv" || ext === "xlsx") score += 5; else if (ext === "pdf") score += 4;
    else if (/\.(xls|docx?|zip)(\?|$)/i.test(url.pathname)) continue; // formats we cannot read
    if (/register/.test(hay)) score += 3;
    if (/\bhmo|multiple occupation|licensed (houses|properties)/.test(hay)) score += 2;
    if (/licen[cs]e/.test(hay)) score += 1;
    if (/application|apply|form\b|fee|polic|guidance|condition|leaflet|standard|amenit|fire|checklist|privacy|minutes|agenda|report\b/.test(hay)) score -= 4;
    if (!ext || score < 5) continue;
    url.hash = "";
    const prev = found.get(url.href);
    if (!prev || prev.score < score) found.set(url.href, { url: url.href, text, score });
  }
  return [...found.values()].sort((a, b) => b.score - a.score).slice(0, 4);
}

export const registerSearchUrl = (council: string) => `https://www.google.com/search?q=${encodeURIComponent(`${council} HMO public register of licensed houses`)}`;

export const schemesSearchUrl = (council: string) => `https://www.google.com/search?q=${encodeURIComponent(`${council} council additional licensing selective licensing scheme`)}`;
