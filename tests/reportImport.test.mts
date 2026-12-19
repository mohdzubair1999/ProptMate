import { readFileSync } from "node:fs";
import { readJsonSafely, readFailureMessage, uploadFailureMessage, safeUploadName } from "../lib/reportImportErrors";
let pass = 0, fail = 0; const ok = (n: string, c: boolean, x: any = "") => { c ? pass++ : (fail++, console.log("FAIL:", n, JSON.stringify(x).slice(0, 300))); };
const rd = (p: string) => readFileSync(p, "utf8");
const res = (t: string) => ({ text: async () => t });

ok("a server that answers with a web page or plain text never crashes the screen", (await readJsonSafely(res("<html>An error occurred</html>"))) === null && (await readJsonSafely(res("Request Entity Too Large"))) === null && (await readJsonSafely(res(""))) === null && (await readJsonSafely({ text: async () => { throw new Error("x"); } })) === null);
ok("a normal answer is read", (await readJsonSafely(res('{"extracted":{"a":1}}')))?.extracted.a === 1);
const m = (s: number, e?: unknown) => readFailureMessage(s, e);
ok("each failure says what actually went wrong, in plain words", /signed out/.test(m(401)) && /wait a few minutes/.test(m(429)) && /took too long/.test(m(504)) && /took too long/.test(m(408)) && /20 MB/.test(m(413)) && /didn't finish/.test(m(500)) && /didn't finish/.test(m(502)) && /Couldn't read this report/.test(m(400)));
ok("the app's own plain messages are shown as they are, but a web page or JSON is never shown", m(400, "Please upload the report as a PDF, or as JPG or PNG photos.") === "Please upload the report as a PDF, or as JPG or PNG photos." && !/<html/.test(m(500, "<html><body>boom</body></html>")) && !/\{/.test(m(500, '{"a":1}')) && !m(500, "x".repeat(400)).startsWith("xxxx"));
ok("upload failures: wrong type, too large, signed out, anything else", /isn't accepted/.test(uploadFailureMessage(new Error("Content type not allowed"))) && /too large/.test(uploadFailureMessage(new Error("File size too large"))) && /signed out/.test(uploadFailureMessage(new Error("Not authenticated"))) && /connection/.test(uploadFailureMessage(new Error("network down"))) && /connection/.test(uploadFailureMessage("odd")));
const n = safeUploadName("../../etc/Passwd Report (Final).PDF");
ok("the storage name is safe: no folders, no odd characters, real extension kept", !/[\\/]/.test(n) && /^\d+-[a-z0-9-]+\.pdf$/.test(n) && /^\d+-report\.pdf$/.test(safeUploadName(undefined)) && /\.jpg$/.test(safeUploadName("IMG 1.JPG")) && !/\.\./.test(n), n);

const tok = rd("app/api/upload-document/token/route.ts");
ok("the permission route needs a signed-in user, answers 401 otherwise, and is rate limited", /const session = await getSession\(\);\s*if \(!session\?\.user\)/.test(tok) && /status: 401/.test(tok) && /userRateLimit\(session, "upload-document-token"/.test(tok));
ok("the permission is for one folder only, rejects folder tricks, PDF and photo types only, 20 MB, short-lived", /startsWith\(REPORT_FOLDER\)/.test(tok) && /REPORT_FOLDER = "check-in-imports\/"/.test(tok) && /includes\("\.\."\)/.test(tok) && /"application\/pdf", "image\/jpeg", "image\/png", "image\/webp"/.test(tok) && !/image\/heic|image\/\*|\*\/\*/.test(tok) && /REPORT_MAX_BYTES = 20 \* 1024 \* 1024/.test(tok) && /maximumSizeInBytes: REPORT_MAX_BYTES/.test(tok) && /10 \* 60 \* 1000/.test(tok) && /addRandomSuffix: true/.test(tok));
ok("the route file exports only what the framework allows (a POST handler and a time limit), or the build fails", (tok.match(/^export .*/gm) || []).every((l) => /^export (async function POST|const maxDuration)/.test(l)), tok.match(/^export .*/gm));
const ex = rd("app/api/ai/import-checkin-report/route.ts");
ok("reading a report is given the same 60 seconds as the other AI routes (it had no limit set, so the host cut it off)", /export const maxDuration = 60/.test(ex));
ok("a file address is only accepted if it is this app's own storage and the reports folder, and never follows a redirect", /onlyBlobUrls\(\[rawUrl\]\)/.test(ex) && /startsWith\("\/check-in-imports\/"\)/.test(ex) && /redirect: "error"/.test(ex));
ok("what the file really is comes from its first bytes (a PDF, or a JPG/PNG/WebP/GIF photo), not from its name", /detectFileType\(buffer\)/.test(ex) && /READABLE_IMAGES = new Set\(\["image\/jpeg", "image\/png", "image\/webp", "image\/gif"\]\)/.test(ex) && /media_type: imageType/.test(ex) && !/file\.type/.test(ex.replace(/file!\.size|file!\.arrayBuffer/g, "")));
ok("the size limit is still 20 MB, checked on what was really received", /MAX_REPORT_BYTES = 20 \* 1024 \* 1024/.test(ex) && /buffer\.length > MAX_REPORT_BYTES/.test(ex));
const cl = rd("app/dashboard/inspections/[id]/import-checkin-report.tsx");
ok("the screen sends the report straight to file storage and no longer pushes it through the app's server (which refuses over ~4.5 MB)", /from "@vercel\/blob\/client"/.test(cl) && /handleUploadUrl: "\/api\/upload-document\/token"/.test(cl) && !/fetch\("\/api\/upload-document"/.test(cl) && /formData\.append\("fileUrl", fileUrl\)/.test(cl) && !/formData\.append\("file", selected\)/.test(cl) && /multipart: selected\.size > 8 \* 1024 \* 1024/.test(cl));
ok("the screen explains the real reason for a failure and never says the same thing for everything", /readFailureMessage\(extractRes\.status, data\?\.error\)/.test(cl) && /uploadFailureMessage\(err\)/.test(cl) && /connection dropped/.test(cl) && !/Couldn't read this report — please try again/.test(cl));
console.log(`reportImport: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
