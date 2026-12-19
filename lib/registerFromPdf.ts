import { withUntrusted } from "@/lib/aiOutputGuard";
import { aiFetch } from "@/lib/aiHttp";

// Many councils publish their public register of licensed HMOs as a PDF table. This reads such a PDF with the AI and turns it into the same
// CSV the rest of the register code uses. Everything the AI returns is re-checked here, row by row, before it is kept: a date has to be a real
// date, a number has to be a plausible number, and a row with no address is dropped. The person is told to spot-check a few lines.

export const isPdf = (b: Buffer) => b.length > 5 && b.subarray(0, 5).toString("latin1") === "%PDF-";
export const MAX_ROWS = 5000;
export const PDF_SUFFIX = " (read from PDF)";

export const REGISTER_SYSTEM_PROMPT =
  "You read a UK council's public register of licensed Houses in Multiple Occupation (HMOs) or other property licences, supplied as a PDF, and copy its table into data. " +
  "Return ONLY a JSON object, no other text, in exactly this shape: " +
  '{"rows":[{"address":"full address as printed","postcode":"postcode or null","licenceNumber":"licence or reference number or null","startDate":"YYYY-MM-DD or null","expiryDate":"YYYY-MM-DD or null","maxOccupants":"number or null"}]} ' +
  "One object per licensed property, in the order shown. Copy only what is printed: never guess, complete or correct an address, number or date. Use null for anything not shown or not legible. " +
  'Dates written as numbers are UK day-first (e.g. "05/08/2026" is 5 August 2026). Do not include the names or contact details of people: leave out the licence holder, agent and manager entirely. ' +
  "Skip headings, page numbers, footers and notes. If the document is not a register of licensed properties, return {\"rows\":[]}.";

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max) : "");
const isoDate = (v: unknown) => {
  const s = clean(v, 12), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return "";
  const y = +m[1], mo = +m[2], d = +m[3], dt = new Date(Date.UTC(y, mo - 1, d));
  return y >= 1990 && y <= 2100 && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? s : "";
};
const ukDate = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export type RegisterRow = { address: string; postcode: string; licenceNumber: string; start: string; expiry: string; maxOccupants: string };

export function sanitizeRows(raw: any): RegisterRow[] {
  const list = Array.isArray(raw?.rows) ? raw.rows : [];
  const out: RegisterRow[] = [];
  for (const r of list.slice(0, MAX_ROWS)) {
    if (!r || typeof r !== "object") continue;
    const address = clean(r.address, 250);
    if (address.length < 5) continue;
    const pc = clean(r.postcode, 10).toUpperCase();
    const mx = parseInt(clean(typeof r.maxOccupants === "number" ? String(r.maxOccupants) : r.maxOccupants, 4), 10);
    out.push({
      address,
      postcode: /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/.test(pc) ? pc : "",
      licenceNumber: clean(r.licenceNumber, 60),
      start: isoDate(r.startDate), expiry: isoDate(r.expiryDate),
      maxOccupants: Number.isFinite(mx) && mx >= 1 && mx <= 60 ? String(mx) : "",
    });
  }
  return out;
}

export function rowsToCsv(rows: RegisterRow[]): string {
  const head = "Address,Postcode,Licence number,Start date,Expiry date,Max occupants";
  return [head, ...rows.map((r) => [r.address, r.postcode, r.licenceNumber, ukDate(r.start), ukDate(r.expiry), r.maxOccupants].map(csvCell).join(","))].join("\n");
}

export async function readRegisterPdf(bytes: Buffer, opts: { apiKey?: string; fetchImpl?: typeof fetch } = {}): Promise<{ ok: true; csv: string; rows: number } | { ok: false; error: string }> {
  const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY ?? "";
  if (!apiKey) return { ok: false, error: "Reading PDFs needs the AI service, which is not set up. Save the register as CSV or Excel instead." };
  try {
    const res = await aiFetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 16000,
        system: withUntrusted(REGISTER_SYSTEM_PROMPT),
        messages: [{ role: "user", content: [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: bytes.toString("base64") } }, { type: "text", text: "Copy the register table as instructed." }] }],
      }),
    }, { label: "Read licence register PDF", budgetMs: 55000, fetchImpl: opts.fetchImpl });
    if (!res.ok) return { ok: false, error: "The PDF could not be read just now. Try again in a minute, or save the register as CSV or Excel." };
    const data = await res.json();
    if (data.stop_reason === "max_tokens") return { ok: false, error: "That register is too long to read in one go. Split the PDF into smaller parts and add each as its own register." };
    const text = data.content?.find((c: any) => c.type === "text")?.text ?? "";
    let parsed: any;
    try { parsed = JSON.parse(text.replace(/```json|```/g, "").trim()); } catch { return { ok: false, error: "The PDF could not be turned into a table. Save the register as CSV or Excel instead." }; }
    const rows = sanitizeRows(parsed);
    if (rows.length === 0) return { ok: false, error: "No licensed properties were found in that PDF. Check it is the council's register." };
    return { ok: true, csv: rowsToCsv(rows), rows: rows.length };
  } catch {
    return { ok: false, error: "The PDF could not be read just now. Try again in a minute." };
  }
}
