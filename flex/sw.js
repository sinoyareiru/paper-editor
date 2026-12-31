const key = "flex-" + self.registration.scope + "-";
const cacheName = key + "0.1.1";
const files = [
  "./",
  "./index.html",
  "./style.css",
  "./theme.css",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./MPLUS1p-Medium.ttf",
  "./defaults.js",
  "./storage.js",
  "./model.js",
  "./app.js",
  "./settings.js",
  "./screens.js",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((c) => c.addAll(files.map((url) => new Request(url, { cache: "reload" })))),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((n) => n.startsWith(key) && n !== cacheName).map((n) => caches.delete(n)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method !== "GET" ||
    !files.some((f) => new URL(f, self.registration.scope).href === e.request.url)
  )
    return;
  e.respondWith(
    caches.open(cacheName).then(async (c) => (await c.match(e.request)) || fetch(e.request)),
  );
});
