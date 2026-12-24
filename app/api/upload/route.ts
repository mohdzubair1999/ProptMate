import { inspectionAccess } from "@/lib/access";
import { userRateLimit } from "@/lib/aiGuard";
import { readUpload, safeFileName } from "@/lib/uploadGuard";
import { getSession } from "@/lib/session";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  // Generous (a big inventory, or a day of offline photos syncing back, uploads hundreds in minutes) but not unlimited:
  // every stored file costs money. A refused upload stays in the offline queue and is retried later, so nothing is lost.
  // The limit check runs WHILE the photo is still arriving (the slow part), instead of before it, which saves a database round trip per photo.
  const limitedPending = userRateLimit(session, "upload", { max: 600, windowMin: 15, companyDaily: 10000, clientShare: 1 });
  const [limited, formData] = await Promise.all([limitedPending, req.formData()]);
  if (limited) return limited;

  const file = formData.get("file") as File | null;
  const itemId = String(formData.get("itemId") || "");
  const fieldId = String(formData.get("fieldId") || "");
  const inspectionId = String(formData.get("inspectionId") || "");
  // A photo queued on the phone carries its own id, so one sent twice (the app closed after the server saved it) is stored once.
  const rawClientId = String(formData.get("clientId") || "");
  const clientId = /^[A-Za-z0-9-]{8,64}$/.test(rawClientId) ? rawClientId : null;

  // When the photo was chosen on the phone (in the order the person chose them): keeps a batch in that order wherever it is shown.
  // Only believed if it is a sensible time (not in the future, not older than 30 days), otherwise the server's own time is used.
  const capturedRaw = Number(formData.get("capturedAt"));
  const capturedAt = Number.isFinite(capturedRaw) && capturedRaw > Date.now() - 30 * 86400000 && capturedRaw <= Date.now() + 24 * 3600000 ? new Date(capturedRaw) : undefined;

  if (!file || (!itemId && !(fieldId && inspectionId))) {
    return NextResponse.json({ error: "Missing file or target id" }, { status: 400 });
  }

  let photo;

  try {
    if (itemId) {
      const item = await prisma.inspectionItem.findFirst({
        where: { id: itemId, inspection: inspectionAccess(session.user as any) },
      });
      if (!item) return NextResponse.json({ error: "Item not found" }, { status: 404 });
      const again = clientId ? await prisma.photo.findFirst({ where: { clientId } }) : null;
      if (again && again.inspectionItemId === itemId) return NextResponse.json(again, { status: 200 });

      const upload = await readUpload(file, { allow: ["image"], maxBytes: 10 * 1024 * 1024 });
      if (!upload.ok) return NextResponse.json({ error: upload.error }, { status: upload.status });
      const blob = await put(`inspection-photos/${itemId}-${Date.now()}-${safeFileName(file.name, upload.type.ext)}`, upload.bytes, { access: "public", contentType: upload.type.mime });
      photo = await prisma.photo.create({ data: { inspectionItemId: itemId, url: blob.url, clientId, ...(capturedAt ? { timestamp: capturedAt } : {}) } });
    } else {
      const inspection = await prisma.inspection.findFirst({
        where: { id: inspectionId, ...inspectionAccess(session.user as any) },
      });
      if (!inspection) return NextResponse.json({ error: "Inspection not found" }, { status: 404 });
      const again = clientId ? await prisma.photo.findFirst({ where: { clientId } }) : null;
      if (again && again.fieldAnswerId) return NextResponse.json(again, { status: 200 });

      const upload = await readUpload(file, { allow: ["image"], maxBytes: 10 * 1024 * 1024 });
      if (!upload.ok) return NextResponse.json({ error: upload.error }, { status: upload.status });

      const answer = await prisma.fieldAnswer.upsert({
        where: { inspectionId_fieldId: { inspectionId, fieldId } },
        update: {},
        create: { inspectionId, fieldId },
      });

      const blob = await put(`field-photos/${answer.id}-${Date.now()}-${safeFileName(file.name, upload.type.ext)}`, upload.bytes, { access: "public", contentType: upload.type.mime });
      photo = await prisma.photo.create({ data: { fieldAnswerId: answer.id, url: blob.url, clientId, ...(capturedAt ? { timestamp: capturedAt } : {}) } });
    }
  } catch (err: any) {
    // Surfaces the actual failure reason (a Blob quota error, a database issue, whatever it
    // turns out to be) instead of letting it become an unhandled exception that reaches the
    // client as a bare 500 with no detail — every prior failure of this kind showed up to the
    // person as the exact same generic "Upload failed" message regardless of cause.
    return NextResponse.json({ error: err?.message || "Upload failed" }, { status: 500 });
  }

  return NextResponse.json(photo, { status: 201 });
}
