// 离线外壳与通知接收端
const CACHE = "study-planner-v5";
const SHELL = [
  "./", "./index.html", "./app.css", "./lib.js", "./seed.js", "./cloud.js",
  "./config.js", "./app.js", "./manifest.webmanifest", "./icon.svg",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)),
    )).then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
self.addEventListener("push", (e) => {
  let text = "今日学习安排已更新";
  try { if (e.data) text = e.data.text() || text; } catch (_) { /* keep default */ }
  e.waitUntil(self.registration.showNotification("MyLesson", { body: text }));
});
