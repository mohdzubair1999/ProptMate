import Link from "next/link";

// The top bar of every public page.
export default function SiteNav() {
  return (
    <header className="sticky top-0 z-30 bg-paper/90 backdrop-blur border-b border-line/70">
      <nav className="max-w-7xl mx-auto flex items-center justify-between px-6 sm:px-10 h-16" aria-label="Main">
        <Link href="/" className="font-display font-700 text-xl tracking-tight text-ink">ProptMate</Link>
        <div className="flex items-center gap-1 sm:gap-2">
          <Link href="/features" className="hidden sm:inline text-sm text-slate hover:text-ink transition-colors px-3 py-2">Features</Link>
          <Link href="/pricing" className="text-sm text-slate hover:text-ink transition-colors px-2 sm:px-3 py-2">Pricing</Link>
          <Link href="/help" className="hidden md:inline text-sm text-slate hover:text-ink transition-colors px-3 py-2">Tutorials</Link>
          <Link href="/login" className="text-sm text-slate hover:text-ink transition-colors px-2 sm:px-3 py-2">Log in</Link>
          <Link href="/signup" className="text-sm whitespace-nowrap bg-ink text-white px-4 sm:px-5 py-2.5 rounded-full hover:bg-signal transition-colors ml-1"><span className="sm:hidden">Start free</span><span className="hidden sm:inline">Get started free</span></Link>
        </div>
      </nav>
    </header>
  );
}
