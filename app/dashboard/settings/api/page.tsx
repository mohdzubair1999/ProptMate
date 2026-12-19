import Link from "next/link";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { revokeApiKey } from "@/lib/actions/apiKeys";
import CreateKeyForm from "./create-key-form";
import { API_PER_MINUTE } from "@/lib/apiAuth";

export const metadata = { title: "API access" };

export default async function ApiPage() {
  const session = await getSession();
  const user = session?.user as any;
  const isAdmin = user?.role === "ADMIN" && !!user?.companyId;
  const keys = isAdmin ? await prisma.apiKey.findMany({ where: { companyId: user.companyId, revokedAt: null }, select: { id: true, name: true, prefix: true, createdAt: true, lastUsedAt: true }, orderBy: { createdAt: "desc" }, take: 20 }) : [];
  const fmt = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "never");
  return (
    <main className="max-w-2xl">
      <Link href="/dashboard/settings" className="text-sm text-slate hover:text-ink">← Back to settings</Link>
      <h1 className="font-display font-700 text-2xl text-ink mt-4">API access</h1>
      <p className="text-sm text-slate mt-1">Let another system read your properties and inspections. Keys are read-only: they can look at your data but never change it. Treat a key like a password.</p>
      {!isAdmin ? <p className="text-sm text-slate mt-4" data-testid="api-not-allowed">Only an Admin can manage API keys.</p> : (
        <div className="mt-5 space-y-5">
          <CreateKeyForm />
          <ul className="space-y-2" data-testid="key-list">
            {keys.length === 0 && <li className="text-sm text-slate">No active keys.</li>}
            {keys.map((k) => (
              <li key={k.id} className="bg-white border border-line rounded-xl p-4 flex items-center gap-3">
                <div className="flex-1 min-w-0"><p className="text-sm font-medium text-ink">{k.name}</p><p className="text-xs text-slate">{k.prefix}… · made {fmt(k.createdAt)} · last used {fmt(k.lastUsedAt)}</p></div>
                <form action={revokeApiKey}><input type="hidden" name="id" value={k.id} /><button className="text-sm text-red-600 hover:underline">Revoke</button></form>
              </li>
            ))}
          </ul>
          <div className="bg-white border border-line rounded-xl p-5 text-sm text-slate space-y-2">
            <h2 className="font-display font-600 text-ink">How to use it</h2>
            <p>Send the key in a header: <code className="text-xs">Authorization: Bearer pm_live_...</code></p>
            <ul className="list-disc ml-5 space-y-1">
              <li><code className="text-xs">GET /api/v1/properties</code></li>
              <li><code className="text-xs">GET /api/v1/inspections</code> (filters: status, type, propertyId)</li>
              <li><code className="text-xs">GET /api/v1/inspections/&lt;id&gt;</code> (with inventory items)</li>
            </ul>
            <p>Lists return up to 100 rows. If the answer has a <code className="text-xs">next</code> value, pass it back as <code className="text-xs">?after=</code> for the next page. Limit: {API_PER_MINUTE} requests a minute per key.</p>
          </div>
        </div>
      )}
    </main>
  );
}
