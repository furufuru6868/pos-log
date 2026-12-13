
const CACHE = "pos-log-v031";
const BASE = new URL("./", self.location.href);
const HOME = new URL("index.html", BASE).href;

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE).then(cache =>
      cache.addAll([
        HOME,
        new URL("manifest.json", BASE).href
      ])
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key =>
          key.startsWith("pos-log-") &&
          key !== CACHE
        ).map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.origin !== BASE.origin ||
    !url.pathname.startsWith(BASE.pathname)
  ) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, {cache: "no-store"})
        .then(async response => {
          if (!response.ok) throw new Error();
          const cache = await caches.open(CACHE);
          await cache.put(HOME, response.clone());
          return response;
        })
        .catch(async () =>
          (await caches.match(HOME)) ||
          new Response("Offline", {status: 503})
        )
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then(async cache => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await cache.match(request)) ||
          new Response("Offline", {status: 503});
      }
    })
  );
});
