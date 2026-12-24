"use client";

import { useRouter } from "next/navigation";
import { UI_LANG_COOKIE, UI_LANGUAGES } from "@/lib/uiText";

// Remembers the choice in a small cookie (it holds only a language code, nothing private) and reloads the page's server parts.
export default function UiLanguagePicker({ lang, label }: { lang: string; label: string }) {
  const router = useRouter();
  return (
    <label className="block mt-3 text-xs text-white/50">
      {label}
      <select
        value={lang}
        aria-label={label}
        onChange={(e) => {
          document.cookie = `${UI_LANG_COOKIE}=${encodeURIComponent(e.target.value)}; path=/; max-age=31536000; samesite=lax`;
          router.refresh();
        }}
        className="mt-1 block w-full bg-white/10 text-white text-sm rounded-md px-2 py-1"
      >
        {UI_LANGUAGES.map((l) => <option key={l.code} value={l.code} className="text-ink">{l.native}</option>)}
      </select>
    </label>
  );
}
