import Link from "next/link";
import { FOOTER_LINKS } from "@/lib/siteContent";

export default function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="max-w-7xl mx-auto px-6 sm:px-10 py-14 grid gap-10 md:grid-cols-[1.4fr_2fr]">
        <div>
          <p className="font-display font-700 text-xl text-ink">ProptMate</p>
          <p className="text-sm text-slate mt-3 max-w-xs">The calm way to inspect, license and look after rented property, across the UK and Europe.</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-8 gap-y-3 text-sm">
          {FOOTER_LINKS.map((l) => <Link key={l.href} href={l.href} className="text-slate hover:text-ink transition-colors">{l.label}</Link>)}
        </div>
      </div>
      <p className="border-t border-line text-center text-sm text-slate py-6 px-6">© {new Date().getFullYear()} ProptMate, a product of ZKM Holdings Limited. All rights reserved.</p>
    </footer>
  );
}
