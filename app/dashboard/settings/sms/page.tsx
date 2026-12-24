import Link from "next/link";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { smsConfigured } from "@/lib/sms";
import SmsForm from "./form";

export const metadata = { title: "Text reminders" };

export default async function SmsPage() {
  const session = await getSession();
  const u = session?.user as any;
  const me = u?.id && u.role !== "CLIENT" ? await prisma.user.findUnique({ where: { id: u.id }, select: { smsPhone: true, smsOptIn: true } }) : null;
  return (
    <main className="max-w-2xl">
      <Link href="/dashboard/settings" className="text-sm text-slate hover:text-ink">← Back to settings</Link>
      <h1 className="font-display font-700 text-2xl text-ink mt-4">Text reminders</h1>
      <p className="text-sm text-slate mt-1">Get a text the evening before a day with inspections, and when a check-out is coming up. Only you can set your own number, and you can switch it off at any time.</p>
      {!smsConfigured() && <p className="mt-4 text-sm bg-amber-50 border border-amber-300 rounded-lg p-3" data-testid="sms-not-configured">Text sending is not switched on for this ProptMate yet, so nothing will be sent. You can still save your number now.</p>}
      {me ? <div className="mt-5"><SmsForm phone={me.smsPhone ?? ""} optIn={me.smsOptIn} /></div> : <p className="text-sm text-slate mt-4">Not available for this account.</p>}
    </main>
  );
}
