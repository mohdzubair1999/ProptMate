import { callVisionTool, NO_FORCED_TOOL } from "../lib/ai/vision";
import { postJsonWithRetry } from "../lib/aiHttp";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, typeof x === "string" ? x.slice(0, 300) : JSON.stringify(x).slice(0, 300))); };
process.env.ANTHROPIC_API_KEY = "ak-test"; process.env.OPENAI_API_KEY = "ok-test";
const err = (status: number, body = "", ra?: string) => ({ ok: false, status, headers: { get: (k: string) => (k.toLowerCase() === "retry-after" ? ra ?? null : null) }, json: async () => ({}), text: async () => body });
const good = (json: any) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => json, text: async () => "" });
const mkf = (replies: any[]) => { const calls: any[] = []; const f: any = async (url: string, init: any) => { calls.push({ url, body: JSON.parse(init.body), headers: init.headers, init }); const r = replies[Math.min(calls.length - 1, replies.length - 1)]; if (r instanceof Error) throw r; return r; }; return { f, calls }; };
const slept: number[] = []; const sleep = async (ms: number) => { slept.push(ms); };
const toolUse = (input: any, name = "record_assessment") => good({ content: [{ type: "text", text: "thinking" }, { type: "tool_use", name, input }], stop_reason: "tool_use" });
const base = { provider: "anthropic" as const, depth: "standard" as const, system: "SYS", parts: [{ type: "text" as const, text: "look" }, { type: "image" as const, image: { base64: "QUJD", mediaType: "image/jpeg" } }], toolName: "record_assessment", toolDescription: "d", schema: { type: "object" }, maxTokens: 900, sleep };
const errLog = console.error; console.error = () => {};
// ---------- anthropic ----------
let m = mkf([toolUse({ condition: "good", notes: "Fine" })]); let r: any = await callVisionTool({ ...base, fetchImpl: m.f });
ok("a normal answer: the tool's input comes back as the data (a text block before the tool block does not matter)", r.ok && r.data.condition === "good" && m.calls.length === 1);
const b = m.calls[0].body; ok("the request forces the one tool, carries the system text, the image and a low temperature (0.2), and the key", b.tool_choice.name === "record_assessment" && b.tools[0].name === "record_assessment" && b.system.startsWith("SYS") && b.system.includes("SECURITY RULES") && b.temperature === 0.2 && b.max_tokens === 900 && b.messages[0].content[1].source.data === "QUJD" && m.calls[0].headers["x-api-key"] === "ak-test" && m.calls[0].url === "https://api.anthropic.com/v1/messages");
slept.length = 0; m = mkf([err(529), toolUse({ a: 1 })]); r = await callVisionTool({ ...base, fetchImpl: m.f }); ok("a brief overload (529) is retried and the person never notices", r.ok && m.calls.length === 2 && slept[0] === 600, slept);
m = mkf([err(429, "", "3"), toolUse({ a: 1 })]); slept.length = 0; r = await callVisionTool({ ...base, fetchImpl: m.f }); ok("a 429 honours Retry-After (3 seconds)", r.ok && slept[0] === 3000);
m = mkf([err(500), err(503), err(502)]); r = await callVisionTool({ ...base, fetchImpl: m.f }); ok("three failures in a row: a plain 502, after exactly three tries", !r.ok && r.status === 502 && /AI analysis failed/.test(r.error) && m.calls.length === 3);
for (const s of [400, 401, 403, 404, 422]) { m = mkf([err(s, "bad")]); r = await callVisionTool({ ...base, fetchImpl: m.f }); ok(`a ${s} is not retried`, !r.ok && m.calls.length === 1); }
m = mkf([new Error("socket hang up"), toolUse({ a: 1 })]); r = await callVisionTool({ ...base, fetchImpl: m.f }); ok("a network error is retried", r.ok && m.calls.length === 2);
m = mkf([Object.assign(new Error("x"), { name: "AbortError" })]); r = await callVisionTool({ ...base, fetchImpl: m.f }); ok("a timeout is a 504 'took too long', not retried", !r.ok && r.status === 504 && /too long/.test(r.error) && m.calls.length === 1);
m = mkf([err(400, "temperature is not supported"), toolUse({ a: 1 })]); r = await callVisionTool({ ...base, fetchImpl: m.f }); ok("a model that refuses a temperature setting is asked again without it", r.ok && m.calls.length === 2 && m.calls[0].body.temperature === 0.2 && !("temperature" in m.calls[1].body));
m = mkf([good({ content: [{ type: "tool_use", name: "record_assessment", input: { a: 1 } }], stop_reason: "max_tokens" })]); r = await callVisionTool({ ...base, fetchImpl: m.f }); ok("an answer cut off by the length limit is reported, as before", !r.ok && /cut off/.test(r.error) && r.status === 502 && m.calls.length === 1);
for (const [label, content] of [["no tool block at all", [{ type: "text", text: "I think it is fine" }]], ["a tool block with another name", [{ type: "tool_use", name: "other", input: { a: 1 } }]], ["a tool block whose input is a list", [{ type: "tool_use", name: "record_assessment", input: [1] }]], ["a tool block whose input is null", [{ type: "tool_use", name: "record_assessment", input: null }]], ["no content", []]] as const) { m = mkf([good({ content, stop_reason: "tool_use" })]); r = await callVisionTool({ ...base, fetchImpl: m.f }); ok(`${label}: 'didn't return a usable answer', not retried`, !r.ok && /usable answer/.test(r.error) && m.calls.length === 1); }
m = mkf([{ ok: true, status: 200, headers: { get: () => null }, json: async () => { throw new Error("bad json"); }, text: async () => "" }]); r = await callVisionTool({ ...base, fetchImpl: m.f }); ok("a reply that is not JSON is a clean error, not a crash", !r.ok && r.status === 502);
// ---------- openai ----------
const oa = (args: any, fr = "tool_calls") => good({ choices: [{ finish_reason: fr, message: { tool_calls: [{ function: { arguments: typeof args === "string" ? args : JSON.stringify(args) } }] } }] });
m = mkf([oa({ condition: "worn" })]); r = await callVisionTool({ ...base, provider: "openai", fetchImpl: m.f }); ok("openai: the tool call's arguments come back as data; image sent as a data URL; key as Bearer; temperature 0.2", r.ok && r.data.condition === "worn" && m.calls[0].body.temperature === 0.2 && m.calls[0].body.messages[1].content[1].image_url.url === "data:image/jpeg;base64,QUJD" && m.calls[0].headers.Authorization === "Bearer ok-test" && m.calls[0].url === "https://api.openai.com/v1/chat/completions");
m = mkf([err(503), oa({ a: 1 })]); r = await callVisionTool({ ...base, provider: "openai", fetchImpl: m.f }); ok("openai: retried on a 503", r.ok && m.calls.length === 2);
m = mkf([oa("{ not json")]); r = await callVisionTool({ ...base, provider: "openai", fetchImpl: m.f }); ok("openai: arguments that are not valid JSON are a clean error", !r.ok && /usable answer/.test(r.error));
m = mkf([oa({ a: 1 }, "length")]); r = await callVisionTool({ ...base, provider: "openai", fetchImpl: m.f }); ok("openai: 'length' means cut off", !r.ok && /cut off/.test(r.error));
m = mkf([oa([1, 2])]); r = await callVisionTool({ ...base, provider: "openai", fetchImpl: m.f }); ok("openai: arguments that are a list are refused", !r.ok);
m = mkf([good({ choices: [] })]); r = await callVisionTool({ ...base, provider: "openai", fetchImpl: m.f }); ok("openai: no choices is a clean error", !r.ok);
// ---------- a model that refuses a forced tool choice (the real error seen on the live site) ----------
const refuse = () => err(400, JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: 'tool_choice: type "tool" and "any" are not supported for this model.' } }));
NO_FORCED_TOOL.clear();
m = mkf([refuse(), toolUse({ condition: "good" })]); r = await callVisionTool({ ...base, depth: "deep", fetchImpl: m.f });
ok("a refused forced tool choice is repeated with the choice left to the model, and the answer comes through", r.ok && r.data.condition === "good" && m.calls.length === 2 && m.calls[0].body.tool_choice.type === "tool" && m.calls[1].body.tool_choice.type === "auto", m.calls.map((c) => c.body.tool_choice));
ok("the repeat tells the model to answer only through the tool, and keeps the safety rules", /MUST answer by calling the tool "record_assessment"/.test(m.calls[1].body.system) && m.calls[1].body.system.includes("SECURITY RULES") && m.calls[1].body.tools[0].name === "record_assessment");
m = mkf([toolUse({ a: 2 })]); r = await callVisionTool({ ...base, depth: "deep", fetchImpl: m.f });
ok("once learned, that model goes straight to the working request (no wasted refusal)", r.ok && m.calls.length === 1 && m.calls[0].body.tool_choice.type === "auto");
m = mkf([toolUse({ a: 3 })]); r = await callVisionTool({ ...base, depth: "standard", fetchImpl: m.f });
ok("other models are still forced, as before", r.ok && m.calls[0].body.tool_choice.type === "tool");
NO_FORCED_TOOL.clear();
m = mkf([err(400, "some other problem")]); r = await callVisionTool({ ...base, depth: "deep", fetchImpl: m.f });
ok("any other 400 is NOT repeated, and the provider's reason is kept", !r.ok && m.calls.length === 1 && /some other problem/.test((r as any).detail || ""), r);
m = mkf([refuse(), refuse()]); r = await callVisionTool({ ...base, depth: "deep", fetchImpl: m.f }); NO_FORCED_TOOL.clear();
ok("if even the repeat is refused it stops after two requests with a clear error", !r.ok && m.calls.length === 2);
// ---------- deep depth picks the deep model ----------
m = mkf([toolUse({ a: 1 })]); await callVisionTool({ ...base, depth: "deep", fetchImpl: m.f }); ok("deep depth uses the deep model", /sonnet/.test(m.calls[0].body.model) && /haiku/.test((await (async () => { const mm = mkf([toolUse({ a: 1 })]); await callVisionTool({ ...base, fetchImpl: mm.f }); return mm.calls[0].body.model; })())));
// ---------- the shared helper itself ----------
const post = (replies: any[], extra: any = {}) => { const mm = mkf(replies); return postJsonWithRetry({ url: "https://x", headers: {}, body: (wt) => ({ wt }), label: "t", fetchImpl: mm.f, sleep, ...extra }).then((res) => ({ res, calls: mm.calls })); };
let t = await post([good({ ok: 1 })]); ok("the helper returns the parsed reply and the attempt count", t.res.ok && (t.res as any).data.ok === 1 && (t.res as any).attempts === 1);
t = await post([err(400, "temperature nope"), good({ ok: 1 })], { temperatureFallback: true }); ok("the temperature fallback only happens when asked for", t.res.ok && t.calls.length === 2 && t.calls[0].body.wt === false && t.calls[1].body.wt === true);
t = await post([err(400, "temperature nope")], { temperatureFallback: false }); ok("...and not when it is not", !t.res.ok && t.calls.length === 1);
let clock = 0; t = await post([err(500), good({ ok: 1 })], { now: () => (clock += 46000), budgetMs: 50000 }); ok("no retry when less than six seconds of the budget are left", !t.res.ok && t.calls.length === 1);
let n = 0; const calls3 = await post([err(500), err(500), err(500), good({ ok: 1 })]); ok("never more than three attempts, however long the failures go on", !calls3.res.ok && calls3.calls.length === 3);
console.error = errLog; console.log(`\nShared AI call helper and vision tool: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
