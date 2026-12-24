import Link from "next/link";

// One tab bar for the whole Compliance area: certificates and licences side by side, with the guide, council registers and schemes beside them.
const TABS = [
  { key: "certificates", label: "Certificates", href: "/dashboard/compliance", staff: false },
  { key: "overview", label: "Licences", href: "/dashboard/licensing", staff: false },
  { key: "guide", label: "Licensing guide", href: "/dashboard/licensing/guide", staff: false },
  { key: "registers", label: "Council registers", href: "/dashboard/settings/registers", staff: true },
  { key: "schemes", label: "Licensing schemes", href: "/dashboard/settings/schemes", staff: true },
] as const;
export type TabKey = (typeof TABS)[number]["key"];

export default function LicensingTabs({ active, canManage }: { active: TabKey; canManage: boolean }) {
  return (
    <nav className="mt-5 border-b border-line flex gap-1 overflow-x-auto" aria-label="Compliance sections" data-testid="licensing-tabs">
      {TABS.filter((t) => !t.staff || canManage).map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined} data-testid={`tab-${t.key}`}
          className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${t.key === active ? "border-signal text-ink" : "border-transparent text-slate hover:text-ink"}`}>{t.label}</Link>
      ))}
    </nav>
  );
}
