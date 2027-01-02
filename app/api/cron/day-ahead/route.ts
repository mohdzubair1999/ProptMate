import { hasCronSecret } from "@/lib/safeEqual";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ukDayRange } from "@/lib/routePlan";
import { dayAheadText, sendSms, smsConfigured } from "@/lib/sms";

// Early evening: texts each person who switched texts on a summary of tomorrow's draft inspections.
export async function GET(request: NextRequest) {
  if (!hasCronSecret(request.headers.get("authorization"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!smsConfigured()) return NextResponse.json({ skipped: "texts are not configured" });
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const range = ukDayRange(tomorrow);
  if (!range) return NextResponse.json({ error: "bad date" }, { status: 500 });
  const rows = await prisma.inspection.findMany({
    where: { status: "draft", deletedAt: null, scheduledDate: { gte: range.start, lt: range.end }, property: { archivedAt: null }, inspector: { smsOptIn: true, smsPhone: { not: null } } },
    select: { scheduledDate: true, property: { select: { address: true } }, inspector: { select: { id: true, smsPhone: true } } },
    take: 1000,
  });
  const byPerson = new Map<string, { phone: string; jobs: { address: string; at: Date | null }[] }>();
  for (const r of rows) {
    if (!r.inspector.smsPhone) continue;
    const e = byPerson.get(r.inspector.id) ?? { phone: r.inspector.smsPhone, jobs: [] };
    e.jobs.push({ address: r.property.address, at: r.scheduledDate });
    byPerson.set(r.inspector.id, e);
  }
  let sent = 0;
  for (const p of byPerson.values()) {
    const text = dayAheadText(p.jobs, "tomorrow");
    if (text && (await sendSms(p.phone, text))) sent++;
  }
  return NextResponse.json({ people: byPerson.size, sent });
}
