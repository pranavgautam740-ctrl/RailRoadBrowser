const files={"icons.js":"sha256-05b/5euBpO25v2xrx80HwHpGQxoWZGaPcCWKrloE+z0=","index.html":"sha256-p5M4PLCAkkLbdOt9B2yyM3hxGHmmUAXIiN4Mj8YWHbc=","main.js":"sha256-gPXIwjBv1dUDC46+tTjAD1xFfBR+wt3iPw6Hrb4Rd/A=","map.js":"sha256-pWDzLd16LRlhOEdnRHMNX3uZYUPv6kkaQs0bTk7usGw=","mark.svg":"sha256-M0kksOI6fwf95DpyKRCnjY0okD6oN8ewjhiOPhzKOX4=","operations.js":"sha256-G8OPu5w48TrEotZdx14A+JeUQaY1irA1cFgxzUA2toU=","panels.js":"sha256-jmDwfE/23NwKDpEaMFYNpqEDVbaz9JKBHPhmP3ZP3Nk=","ui.js":"sha256-BMxWJnTwFvQnICFDrS6bLz9wuMsSadAsIsTOXPykvNg=","dialogs.js":"sha256-/h4ThNAFsMz+X/cdBRdx3t+SkyV6UJU/l8FNZehJ9us=","scenery.js":"sha256-/vXmhd5DEqV5NKt9S5aDkWUNr4B/ZlpR5w9t9glGBCQ=","sim.js":"sha256-jBFtDA02QDheO2S1JdjCHeW7iPyZ+vYy0Wz9J7g0+CU=","storage.js":"sha256-Ac5BPoykW5rQUOCQfTKAhnQXSiL+Ci0AwDR87qykUXg=","style.css":"sha256-SzYNOyPucTBPsqSlpQ8WX/07UX3G9cKXpBjyThn2/Q4=","validate.js":"sha256-2f9EUxvo1VO1QPqMsLd72gWiFinRWlQKQVSFrJzJxxs=","world.js":"sha256-0/Tp4o3VleOIgFEn30LAe85haiykze/3EtXTr7bC9Gw="}, revision="f66c1e539fff703d1bd43af4c5fb5915d796ce6a6b912c3bee82a79decd827be";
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
