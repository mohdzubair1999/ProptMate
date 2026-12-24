import Link from "next/link";

export default function SettingsPage() {
  return (
    <main>
      <h1 className="font-display font-700 text-2xl text-ink">Settings</h1>

      <div className="mt-8 grid sm:grid-cols-2 gap-4">
        <Link href="/dashboard/settings/help" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Help &amp; tutorials</h2>
          <p className="text-sm text-slate mt-1">Video tutorials and step-by-step guides: inventories, mid-term inspections, floor plans, sharing and more.</p>
        </Link>

        <Link href="/dashboard/settings/templates" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Report templates</h2>
          <p className="text-sm text-slate mt-1">Build the sections and fields inspectors see for each inspection type.</p>
        </Link>

        <Link href="/dashboard/settings/team" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Team</h2>
          <p className="text-sm text-slate mt-1">Add or remove team members and manage their roles.</p>
        </Link>

        <Link href="/dashboard/settings/clients" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Client details</h2>
          <p className="text-sm text-slate mt-1">Save your clients&apos; names, addresses and emails once, and have them filled in for you.</p>
        </Link>

        <Link href="/dashboard/settings/price-list" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Price list</h2>
          <p className="text-sm text-slate mt-1">What typical fixes cost, so check-outs can suggest a draft deposit schedule for you to review.</p>
        </Link>

        <Link href="/dashboard/settings/export" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Download your data</h2>
          <p className="text-sm text-slate mt-1">Get all your properties, inspections and report PDFs in one ZIP.</p>
        </Link>

        <Link href="/dashboard/settings/api" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">API access</h2>
          <p className="text-sm text-slate mt-1">Read-only keys so another system can look at your properties and inspections.</p>
        </Link>

        <Link href="/dashboard/settings/sms" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Text reminders</h2>
          <p className="text-sm text-slate mt-1">A text the evening before a busy day, and before a check-out.</p>
        </Link>

        <Link href="/dashboard/settings/registers" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Licence registers</h2>
          <p className="text-sm text-slate mt-1">Add a council's public licence list so addresses are checked against it.</p>
        </Link>

        <Link href="/dashboard/settings/schemes" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Licensing schemes</h2>
          <p className="text-sm text-slate mt-1">Note schemes a council has announced, so properties in that ward show them before they start.</p>
        </Link>

        <Link href="/dashboard/settings/integrations" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Integrations</h2>
          <p className="text-sm text-slate mt-1">Connect a CRM so a new tenancy automatically schedules its check-in.</p>
        </Link>

        <Link href="/dashboard/settings/security" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Security</h2>
          <p className="text-sm text-slate mt-1">Review suspicious activity on public forms and the integrations webhook, and block an IP if needed.</p>
        </Link>

        <Link href="/dashboard/settings/billing" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Billing</h2>
          <p className="text-sm text-slate mt-1">Manage your plan, payment method, and invoices.</p>
        </Link>

        <Link href="/dashboard/settings/account" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Account</h2>
          <p className="text-sm text-slate mt-1">Export your data, or delete your account.</p>
        </Link>

        <Link href="/dashboard/settings/ai-usage" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">AI usage</h2>
          <p className="text-sm text-slate mt-1">How many AI requests your team has made, by feature and by day.</p>
        </Link>

        <Link href="/dashboard/settings/ai-feedback" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">AI misses</h2>
          <p className="text-sm text-slate mt-1">Things your team said the photo analysis left out, used to improve it.</p>
        </Link>

        <Link href="/dashboard/settings/audit-log" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Audit log</h2>
          <p className="text-sm text-slate mt-1">Who changed what, when — across properties, inspections, and compliance.</p>
        </Link>

        <Link href="/dashboard/settings/recently-deleted" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Recently deleted</h2>
          <p className="text-sm text-slate mt-1">Restore an inspection or report deleted by accident.</p>
        </Link>

        <Link href="/download" className="bg-white border border-line rounded-xl p-6 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-lg text-ink">Download ProptMate</h2>
          <p className="text-sm text-slate mt-1">Get the app on Android, Mac, or iPhone/iPad — with clear instructions for each.</p>
        </Link>
      </div>

      <h2 className="font-display font-600 text-sm text-slate uppercase tracking-wide mt-10">Company & legal</h2>
      <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Link href="/about" className="bg-white border border-line rounded-xl p-5 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-ink">About</h2>
        </Link>
        <Link href="/contact" className="bg-white border border-line rounded-xl p-5 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-ink">Contact</h2>
        </Link>
        <Link href="/privacy" className="bg-white border border-line rounded-xl p-5 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-ink">Privacy Policy</h2>
        </Link>
        <Link href="/terms" className="bg-white border border-line rounded-xl p-5 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-ink">Terms of Service</h2>
        </Link>
        <Link href="/cookies" className="bg-white border border-line rounded-xl p-5 hover:border-ink transition-colors">
          <h2 className="font-display font-600 text-ink">Cookie Policy</h2>
        </Link>
      </div>
    </main>
  );
}
