import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { userRateLimit } from "@/lib/aiGuard";

export const maxDuration = 30;

// A big report (an agency's check-in PDF is often 5 to 30 MB) cannot be sent THROUGH the app's server: the hosting refuses any request
// over about 4.5 MB. So the browser sends it straight to file storage, and this route only hands out a short-lived permission to do that:
// signed-in staff only, one folder only, PDF or photo types only, 20 MB at most, ten minutes to use it. What the file REALLY is gets
// checked when it is read (see /api/ai/import-checkin-report), because the label a browser gives a file can be anything.
const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const REPORT_FOLDER = "check-in-imports/";
const REPORT_MAX_BYTES = 20 * 1024 * 1024;

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const limited = await userRateLimit(session, "upload-document-token", { max: 30, windowMin: 15, companyDaily: 500 });
  if (limited) return limited;

  let body: HandleUploadBody;
  try {
    body = (await req.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  try {
    const result = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (typeof pathname !== "string" || !pathname.startsWith(REPORT_FOLDER) || pathname.includes("..") || pathname.length > 200) throw new Error("That upload is not allowed.");
        return { allowedContentTypes: ALLOWED_TYPES, maximumSizeInBytes: REPORT_MAX_BYTES, addRandomSuffix: true, validUntil: Date.now() + 10 * 60 * 1000 };
      },
    });
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Couldn't start the upload" }, { status: 400 });
  }
}
