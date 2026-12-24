import { guardAiText, withUntrusted } from "../aiOutputGuard";
import { fetchAndResizeImage } from "@/lib/fetchAndResizeImage";
import { CONDITION_OPTIONS } from "@/lib/inventoryConditions";
import { CLEANLINESS_OPTIONS } from "@/lib/inventoryCleanliness";
import { postJsonWithRetry } from "@/lib/aiHttp";

export type Depth = "standard" | "deep";
export type Provider = "anthropic" | "openai";
export type Img = { base64: string; mediaType: string };
export type Part = { type: "text"; text: string } | { type: "image"; image: Img };
export type VisionResult = { ok: true; data: Record<string, unknown> } | { ok: false; status: number; error: string; detail?: string };

// Standard keeps the fast, low-cost models the app already uses. Deep uses a more capable (and
// costlier) one, and only ever runs when a person explicitly asks for it.
export const MODELS: Record<Provider, Record<Depth, string>> = {
  anthropic: { standard: "claude-haiku-4-5-20251001", deep: "claude-sonnet-5-5" },
  openai: { standard: "gpt-4o-mini", deep: "gpt-4o" },
};

export const CONDITION_VALUES: string[] = CONDITION_OPTIONS.map((o) => o.value);
// "custom" is only the dropdown's "type your own" entry, never a value the AI can pick.
export const CLEANLINESS_VALUES: string[] = CLEANLINESS_OPTIONS.map((o) => o.value).filter((v) => v !== "custom");

export function parseDepth(v: unknown): Depth {
  return v === "deep" ? "deep" : "standard";
}

// Honours the requested provider when its key is configured, otherwise falls back to whichever
// is - null means neither is, so the caller can say AI isn't set up rather than failing obscurely.
export function pickProvider(requested: unknown, env: Record<string, string | undefined> = process.env): Provider | null {
  const hasAnthropic = !!env.ANTHROPIC_API_KEY;
  const hasOpenAi = !!env.OPENAI_API_KEY;
  if (requested === "openai" && hasOpenAi) return "openai";
  if (hasAnthropic) return "anthropic";
  if (hasOpenAi) return "openai";
  return null;
}

// Only ever called with URLs the server itself read from the database - never with anything a
// browser sent - so this can't be pointed at an arbitrary address.
export async function loadImages(urls: string[]): Promise<Img[]> {
  return Promise.all(urls.filter((u) => /^https:\/\//i.test(u)).map((u) => fetchAndResizeImage(u)));
}

// Forces the model to answer by calling one tool whose input schema is the shape wanted, so the
// result comes back as structured data rather than prose that has to be parsed. Overloads and brief network
// problems are retried (see lib/aiHttp.ts), so a busy moment at the AI service does not become an error on screen.
// models that refused a forced tool choice (see callVisionTool)
export const NO_FORCED_TOOL = new Set<string>();

export async function callVisionTool(opts: {
  provider: Provider;
  depth: Depth;
  system: string;
  parts: Part[];
  toolName: string;
  toolDescription: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  budgetMs?: number; // the longest it may take, retries included (default 55 seconds)
}): Promise<VisionResult> {
  const system = withUntrusted(opts.system);
  const { provider, depth, parts, toolName, toolDescription, schema, maxTokens } = opts;
  const model = MODELS[provider][depth];
  const common = { fetchImpl: opts.fetchImpl, sleep: opts.sleep, now: opts.now, budgetMs: opts.budgetMs ?? 55_000 };
  if (provider === "anthropic") {
    // Asking the model to call the tool is done by FORCING it. Some models refuse a forced tool choice ("tool_choice: type tool and any are not supported for
    // this model"): for those the request is repeated with the choice left to the model, with a plain instruction to answer through the tool. The model is
    // remembered, so only the first request ever pays for the refusal.
    const send = (forced: boolean) =>
      postJsonWithRetry({
        url: "https://api.anthropic.com/v1/messages",
        headers: { "Content-Type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY || "", "anthropic-version": "2023-06-01" },
        body: (withoutTemperature) => ({
          model,
          max_tokens: maxTokens,
          system: forced ? system : `${system}\n\nYou MUST answer by calling the tool "${toolName}" exactly once. Do not write any other text.`,
          ...(withoutTemperature ? {} : { temperature: 0.2 }),
          tools: [{ name: toolName, description: toolDescription, input_schema: schema }],
          tool_choice: forced ? { type: "tool", name: toolName } : { type: "auto" },
          messages: [{ role: "user", content: parts.map((p) => (p.type === "text" ? { type: "text", text: p.text } : { type: "image", source: { type: "base64", media_type: p.image.mediaType, data: p.image.base64 } })) }],
        }),
        temperatureFallback: true,
        label: "Anthropic vision",
        ...common,
      });
    let r = await send(!NO_FORCED_TOOL.has(model));
    if (!r.ok && !NO_FORCED_TOOL.has(model) && /tool_choice/i.test(r.detail || "")) {
      NO_FORCED_TOOL.add(model);
      r = await send(false);
    }
    if (!r.ok) return r;
    const data = r.data;
    if (data.stop_reason === "max_tokens") return { ok: false, status: 502, error: "The AI's answer was cut off - please try again" };
    const block = (data.content || []).find((b: any) => b?.type === "tool_use" && b?.name === toolName);
    if (!block || typeof block.input !== "object" || block.input === null || Array.isArray(block.input)) return { ok: false, status: 502, error: "The AI didn't return a usable answer - please try again" };
    return { ok: true, data: block.input };
  }

  const r = await postJsonWithRetry({
    url: "https://api.openai.com/v1/chat/completions",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY || ""}` },
    body: () => ({
      model,
      temperature: 0.2,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content: parts.map((p) => (p.type === "text" ? { type: "text", text: p.text } : { type: "image_url", image_url: { url: `data:${p.image.mediaType};base64,${p.image.base64}` } })) },
      ],
      tools: [{ type: "function", function: { name: toolName, description: toolDescription, parameters: schema } }],
      tool_choice: { type: "function", function: { name: toolName } },
    }),
    label: "OpenAI vision",
    ...common,
  });
  if (!r.ok) return r;
  const choice = r.data.choices?.[0];
  if (choice?.finish_reason === "length") return { ok: false, status: 502, error: "The AI's answer was cut off - please try again" };
  const args = choice?.message?.tool_calls?.[0]?.function?.arguments;
  let parsed: unknown;
  try {
    parsed = typeof args === "string" ? JSON.parse(args) : null;
  } catch {
    parsed = null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false, status: 502, error: "The AI didn't return a usable answer - please try again" };
  return { ok: true, data: parsed as Record<string, unknown> };
}

// ---- cleaning what the model sends back: it is suggestion text, never trusted as-is ----

export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = guardAiText(v).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  return t.length > max ? `${t.slice(0, max - 3).trimEnd()}...` : t;
}

export function pickEnum(v: unknown, allowed: readonly string[]): string | null {
  return typeof v === "string" && allowed.includes(v) ? v : null;
}

export function cleanInt(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? parseInt(v, 10) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}
