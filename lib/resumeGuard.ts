// Pure helpers for the "white screen after the phone slept" fix. They decide; the small client component (components/ResumeGuard.tsx) acts.

// The errors a page throws when the app was open across a new release or a long sleep: a script file that no longer exists,
// or a server action the new server does not know. All of them are cured by loading the page again.
const STALE_PATTERNS = [
  /ChunkLoadError/i,
  /Loading chunk [\w-]+ failed/i,
  /Loading CSS chunk/i,
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Failed to find Server Action/i,
  /Server Action .* was not found/i,
];
export function isStaleAppError(message: unknown): boolean {
  const m = typeof message === "string" ? message : message && typeof (message as any).message === "string" ? (message as any).message : "";
  return !!m && STALE_PATTERNS.some((r) => r.test(m));
}

// A page is "blank" when nothing a person could read or tap is on it. Checked a moment after the phone wakes.
export function isBlankPage(text: string, interactiveCount: number, imageCount: number): boolean {
  return text.replace(/\s+/g, "").length < 4 && interactiveCount === 0 && imageCount === 0;
}

// Reload at most once every 20 seconds, so a page that is blank for a different reason can never get stuck in a reload loop.
export const RELOAD_COOLDOWN_MS = 20000;
export function mayReload(lastReloadAt: number | null, now: number): boolean {
  return lastReloadAt === null || !Number.isFinite(lastReloadAt) || now - lastReloadAt >= RELOAD_COOLDOWN_MS || now < lastReloadAt;
}

// ---- a blank page at ANY time (not only after sleep) ----
// The page is looked at every few seconds while it is on screen. One empty look is ignored (a page can be between two screens for a moment);
// two in a row means it really is blank.
export const WATCH_INTERVAL_MS = 3000;
export const nextBlankStreak = (streak: number, blankNow: boolean) => (blankNow ? streak + 1 : 0);
export const RELOAD_WINDOW_MS = 120000;
export const pruneReloads = (times: unknown, now: number): number[] => (Array.isArray(times) ? times.filter((t): t is number => typeof t === "number" && Number.isFinite(t) && now - t < RELOAD_WINDOW_MS && t <= now + 1000) : []);
// First a reload (almost always enough). If it comes back blank again within two minutes, stop reloading and show a plain message with a button,
// so a page that cannot recover never flickers in a loop and never leaves a white screen.
export function watchdogAction(streak: number, recentReloads: number): "none" | "reload" | "fallback" {
  if (streak < 2) return "none";
  return recentReloads < 2 ? "reload" : "fallback";
}

// Never reload underneath someone who is in the middle of typing something.
export function isTypingUnsaved(el: { tagName?: string; type?: string; value?: string; isContentEditable?: boolean } | null | undefined): boolean {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = (el.tagName || "").toUpperCase();
  if (tag === "TEXTAREA") return (el.value || "").trim().length > 0;
  if (tag === "INPUT") return !["button", "submit", "checkbox", "radio", "file", "range", "color", "image", "reset"].includes((el.type || "text").toLowerCase()) && (el.value || "").trim().length > 0;
  return false;
}

// A newer release has been deployed since this page was opened.
export function newerVersionLive(mine: string | undefined, live: unknown): boolean {
  return typeof mine === "string" && typeof live === "string" && mine.length > 0 && live.length > 0 && mine !== "dev" && live !== "dev" && mine !== live;
}
