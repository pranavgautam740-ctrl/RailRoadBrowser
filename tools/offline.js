// build.js prepends the reviewed file hashes and the release revision.
// Each scope owns its own caches, including when hosted in a subdirectory.
const scope = self.registration.scope;
const prefix = "ironvale:" + scope + ":";
const archive = prefix + revision;
const requests = new Map();
for (const [name, integrity] of Object.entries(files)) {
  const url = new URL(name, scope).href;
  requests.set(
    url,
    new Request(url, {
      cache: "reload",
      mode: "same-origin",
      credentials: "omit",
      redirect: "error",
      integrity,
    }),
  );
}

self.addEventListener("install", (event) => {
  // Cache.addAll commits only when the entire release passes integrity checks.
  event.waitUntil(
    caches.open(archive).then((cache) => cache.addAll([...requests.values()])),
  );
});

self.addEventListener("activate", (event) => {
  // Leave a pending update waiting until old pages close.
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== archive)
          await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = event.request.url;
  const request = requests.get(url === scope ? scope + "index.html" : url);
  if (request) {
    event.respondWith(
      caches
        .open(archive)
        .then(async (cache) => (await cache.match(request)) ?? fetch(request)),
    );
  }
});
