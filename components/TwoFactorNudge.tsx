import Link from "next/link";
import { prisma } from "@/lib/prisma";

// Admins and Managers can see and download the whole company's data, so their accounts are the ones worth protecting with two-step sign-in.
// This only reminds them (it never forces it, so nobody can be locked out); it disappears as soon as two-step sign-in is on.
export default async function TwoFactorNudge({ userId, role }: { userId: string | null | undefined; role: string | null | undefined }) {
  if (!userId || (role !== "ADMIN" && role !== "MANAGER")) return null;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { twoFactorEnabled: true } });
  if (!u || u.twoFactorEnabled) return null;
  return (
    <div className="text-sm rounded-xl px-4 py-3 mb-6 border bg-amber-50 border-amber-200 text-amber-800" data-testid="two-factor-nudge">
      Your account can see all of your company&apos;s data. Protect it with two-step sign-in, so a stolen password alone is not enough.{" "}
      <Link href="/dashboard/settings/account" className="underline font-medium">Turn it on</Link>.
    </div>
  );
}
