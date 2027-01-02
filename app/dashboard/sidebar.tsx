"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";
import { clearSessionHint } from "@/lib/sessionHint";
import { isRtl, ui, type UiKey } from "@/lib/uiText";
import { inComplianceArea } from "@/lib/complianceArea";
import UiLanguagePicker from "@/components/UiLanguagePicker";

const links: { href: string; key: UiKey }[] = [
  { href: "/dashboard", key: "dashboard" },
  { href: "/dashboard/properties", key: "properties" },
  { href: "/dashboard/inspections", key: "inspections" },
  { href: "/dashboard/route", key: "myDay" },
  { href: "/dashboard/floor-plans", key: "floorPlans" },
  { href: "/dashboard/tenants", key: "tenants" },
  { href: "/dashboard/compliance", key: "compliance" },
  { href: "/dashboard/settings", key: "settings" },
];
// Stock is an add-on, so its label is plain English rather than one of the translated menu words.
const EXTRA_LINKS = [{ href: "/dashboard/stock", text: "Stock" }];

export default function Sidebar({ email, role, lang }: { email: string; role: string; lang: string }) {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <aside className="hidden md:flex w-64 xl:w-72 shrink-0 bg-ink text-white flex-col justify-between min-h-screen sticky top-0">
      <div>
        <div className="px-7 pt-8 pb-6 flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-signal flex items-center justify-center font-display font-700 text-white" aria-hidden="true">P</span>
          <span className="font-display font-700 text-xl tracking-tight">ProptMate</span>
        </div>
        <nav className="mt-2 flex flex-col gap-1 px-4" aria-label="Main">
          {links.map((link) => {
            const active = link.href === "/dashboard" ? pathname === "/dashboard" : link.href === "/dashboard/compliance" ? inComplianceArea(pathname) : pathname.startsWith(link.href) && !inComplianceArea(pathname);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-4 py-3 rounded-xl text-[15px] transition-colors ${
                  active ? "bg-signal text-white" : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span dir={isRtl(lang) ? "rtl" : "ltr"}>{ui(lang, link.key)}</span>
              </Link>
            );
          })}
          {role !== "CLIENT" && EXTRA_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className={`px-4 py-3 rounded-xl text-[15px] transition-colors ${pathname.startsWith(link.href) ? "bg-signal text-white" : "text-white/70 hover:bg-white/10 hover:text-white"}`}>{link.text}</Link>
          ))}
        </nav>
      </div>

      <div className="px-7 py-6 border-t border-white/10">
        <p className="text-xs text-white/50 truncate">{email}</p>
        <p className="text-xs uppercase tracking-wide text-signal mt-0.5">{role}</p>
        <Link href="/dashboard/profile" className="block mt-3 text-sm text-white/70 hover:text-white transition-colors">
          {ui(lang, "myProfile")}
        </Link>
        <UiLanguagePicker lang={lang} label={ui(lang, "language")} />
        <button onClick={() => signOut({ fetchOptions: { onSuccess: () => { clearSessionHint(); router.push("/"); } } })} className="mt-2 text-sm text-white/70 hover:text-white transition-colors">
          {ui(lang, "logOut")}
        </button>
      </div>
    </aside>
  );
}
