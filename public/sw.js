// Stage 1 service worker — deliberately conservative. Only caches genuinely static assets
// (icons, manifest) so the app installs cleanly and those load instantly. It does NOT cache
// dynamic pages or API responses yet — an inspection app showing STALE data because of an
// overly aggressive cache would be a real correctness problem, not just a minor bug. Proper
// offline form-filling (with a real sync queue) is Stage 2, built deliberately, not bolted
// on here as an afterthought.

const CACHE_NAME = "proptmate-static-v1";
const STATIC_ASSETS = ["/icon-192.png", "/icon-512.png", "/icon-512-maskable.png", "/manifest.webmanifest"];
const INSPECTION_PAGE_CACHE = "proptmate-inspection-pages-v1";
// Every cache this service worker owns - the activate handler below preserves exactly these
// and deletes anything else, so a genuinely retired cache from a future version still gets
// cleaned up without needing to remember to update that logic separately every time a new
// cache is added here.
const CACHES_TO_KEEP = [CACHE_NAME, INSPECTION_PAGE_CACHE];

// How much is kept for offline use. Without a limit every page and photo ever opened was kept, and browsers count each cross-origin
// ("opaque") photo as roughly 7 MB against the storage quota whatever its real size, so a big job could fill the quota and stop caching
// altogether. The newest are kept and the oldest dropped; pages and photos are counted separately so photos can never push pages out.
const MAX_CACHED_PAGES = 25;
const MAX_CACHED_IMAGES = 60;
const isPageRequest = (request) => {
  try {
    const u = new URL(request.url);
    return u.origin === self.location.origin && /^\/dashboard\/inspections\/[^/]+/.test(u.pathname);
  } catch (e) {
    return false;
  }
};
// removes the oldest entries beyond the limits (scaled by `factor`: 0.5 keeps only half, used after the browser reports the storage is full)
async function trimInspectionCache(cache, factor) {
  const keys = await cache.keys();
  const pages = keys.filter(isPageRequest);
  const images = keys.filter((k) => !isPageRequest(k));
  const drop = [
    ...pages.slice(0, Math.max(0, pages.length - Math.floor(MAX_CACHED_PAGES * factor))),
    ...images.slice(0, Math.max(0, images.length - Math.floor(MAX_CACHED_IMAGES * factor))),
  ];
  await Promise.all(drop.map((k) => cache.delete(k)));
}
async function storeForOffline(request, response) {
  try {
    const cache = await caches.open(INSPECTION_PAGE_CACHE);
    try {
      await cache.put(request, response);
    } catch (e) {
      // most likely the storage quota: make room by dropping half of what is kept, and try once more
      await trimInspectionCache(cache, 0.5);
      await cache.put(request, response.clone ? response.clone() : response).catch(() => {});
    }
    await trimInspectionCache(cache, 1);
  } catch (e) {
    /* offline copies are a convenience: never let them break a page */
  }
}

self.addEventListener("install", (event) => {
  // Deliberately not cache.addAll() — that call is all-or-nothing, so a single asset
  // failing to fetch (a typo'd path, a temporary network blip during install) would silently
  // abort the ENTIRE install and leave the service worker doing nothing at all. Caching each
  // asset independently means one bad entry doesn't take the others down with it.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        STATIC_ASSETS.map((asset) =>
          cache.add(asset).catch((err) => console.warn(`Service worker: couldn't cache ${asset}`, err))
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((name) => !CACHES_TO_KEEP.includes(name)).map((name) => caches.delete(name)))
    )
  );
  self.clients.claim();
});

// Stage 2 — network-first caching for inspection pages specifically, so a reload while
// offline shows the last-fetched version of the page an inspector was actually working on,
// rather than the browser's own "no internet" error page. Deliberately network-first, not
// cache-first: the network is always tried before the cache, so a live connection always
// wins and the cache is only ever a last resort when there's genuinely no connectivity at
// all - the same "never prefer a stale cache over live data" caution the comment above
// already established, just extended to the one place offline access actually matters,
// rather than caching every route indiscriminately (settings, billing, etc, where a stale
// cache would be more confusing than useful and isn't what offline mode is actually for).
//
// Photo images are cached the same way, and deliberately regardless of origin - inspection
// photos live on Vercel Blob's own domain, not this app's, so a pathname-based match (like
// the inspection-page one below) would never catch them. Without this, an inspection page's
// own HTML would load fine from cache while offline, but every photo referenced inside it
// would show as a broken image instead - technically "the page loaded" while still leaving
// the person unable to see the one thing (photos) an inspection app is mostly about. Detected
// via the request's own destination rather than matching a specific storage hostname, so this
// stays correct even if the exact blob storage domain format ever changes.

// What a person sees if a page cannot be loaded at all (typically a moment after the phone wakes, before its connection is back):
// a calm page that keeps trying, and opens the real page by itself the moment it can. Without it the browser shows a blank white
// screen or its own error page, and the only way out was closing the app.
const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reconnecting</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FBF8F4;color:#25344A;font-family:system-ui,-apple-system,sans-serif;text-align:center}
div{max-width:340px;padding:24px}h1{font-size:20px;margin:0 0 8px}p{color:#6B6A63;margin:0 0 16px;line-height:1.5}
button{padding:10px 18px;border:0;border-radius:8px;background:#D96B44;color:#fff;font-size:16px}</style></head><body><div role="status">
<h1>Reconnecting&hellip;</h1><p>Waiting for your connection. Anything you added is saved on this device. This page will open by itself.</p>
<button onclick="location.reload()">Try now</button></div>
<script>(function(){function t(){fetch("/api/health",{cache:"no-store"}).then(function(r){if(r.ok)location.reload();else setTimeout(t,2500)}).catch(function(){setTimeout(t,2500)})}
setTimeout(t,1500);document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")t()});window.addEventListener("online",t)})();</script></body></html>`;
const offlinePage = () => new Response(OFFLINE_PAGE, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Only intervene for the specific static assets we deliberately cached above — everything
  // else (pages, API calls, uploads) goes straight to the network untouched.
  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
    return;
  }

  const isInspectionPage = event.request.method === "GET" && /^\/dashboard\/inspections\/[^/]+/.test(url.pathname);
  const isImage = event.request.method === "GET" && event.request.destination === "image";
  const isNavigation = event.request.method === "GET" && event.request.mode === "navigate" && url.origin === self.location.origin;

  // Any other page of the app: straight to the network exactly as before, but if the network is not there, show the
  // reconnecting page instead of a blank screen.
  if (isNavigation && !isInspectionPage) {
    event.respondWith(fetch(event.request).catch(() => offlinePage()));
    return;
  }

  if (isInspectionPage || isImage) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          // Only cache genuinely successful responses - caching an error page would mean
          // that error keeps being served offline instead of the last actually-good version.
          // Cross-origin images without CORS headers (Vercel Blob photo URLs, requested via
          // a plain <img> tag) come back as "opaque" responses, which always report ok as
          // false regardless of whether they actually loaded fine - opaque is accepted here
          // too, since the worst case (caching a genuinely broken opaque response) still just
          // shows as a broken image, no worse than never caching it at all, while correctly
          // caching the overwhelmingly common case of a real, successfully-loaded photo.
          if (response.ok || response.type === "opaque") {
            const responseClone = response.clone();
            event.waitUntil(storeForOffline(event.request, responseClone));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || (isNavigation ? offlinePage() : Response.error())))
    );
  }
});
