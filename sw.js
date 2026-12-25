const files={"icons.js":"sha256-05b/5euBpO25v2xrx80HwHpGQxoWZGaPcCWKrloE+z0=","index.html":"sha256-p5M4PLCAkkLbdOt9B2yyM3hxGHmmUAXIiN4Mj8YWHbc=","main.js":"sha256-ucetTdb/KtnfocZSsxJd0eOGTh6bh28xpAq0790DBf0=","map.js":"sha256-pWDzLd16LRlhOEdnRHMNX3uZYUPv6kkaQs0bTk7usGw=","mark.svg":"sha256-M0kksOI6fwf95DpyKRCnjY0okD6oN8ewjhiOPhzKOX4=","operations.js":"sha256-EyyP5rrzu3F34ibe7gs/aEWC4pnnsAgvcd13cFhZ4Q8=","panels.js":"sha256-sXDDEbM1ZvadPqX4NtpEeEdIKKLty21IStwpAZ8XVIk=","ui.js":"sha256-BMxWJnTwFvQnICFDrS6bLz9wuMsSadAsIsTOXPykvNg=","dialogs.js":"sha256-/h4ThNAFsMz+X/cdBRdx3t+SkyV6UJU/l8FNZehJ9us=","scenery.js":"sha256-/vXmhd5DEqV5NKt9S5aDkWUNr4B/ZlpR5w9t9glGBCQ=","sim.js":"sha256-UdzIEBY5w3XT8XCbS4I0qyuLLgBBtmbZSYrj1g/vlws=","storage.js":"sha256-u3AE96BLuSXDsDMGo3zxRaYiJ7uQoucLJ1GrPaUFrBU=","style.css":"sha256-SzYNOyPucTBPsqSlpQ8WX/07UX3G9cKXpBjyThn2/Q4=","validate.js":"sha256-6le3i39+NLPjZRyoSKGzdgcYL++II+CNJcOXAfwp1sU=","world.js":"sha256-0SukHlIMQEhdgy0oGywmmlbGDHe77jo7iiG3YcAI/bY="}, revision="bff71af7e8a8b25094c51177b4fa4782a1da985697ef321c7873c1438d098472";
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
