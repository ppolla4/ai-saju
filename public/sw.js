// 노스님사주 서비스워커: 화면 파일만 저장해 두었다가 인터넷이 끊겼을 때 보여 준다.
// 풀이·결제·리포트(/api/, /report/)와 다른 사이트(토스, 글꼴)는 손대지 않고 항상 서버로 보낸다.
const CACHE = "nosnim-v4";
const SHELL = ["/", "/style.css", "/app.js", "/i18n.js", "/labels.js", "/picker.js", "/img/nosnim.webp", "/img/nosnim.jpg",
  "/icons/icon-192.png", "/manifest.webmanifest", "/terms.html", "/refund.html", "/privacy.html"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/report/") || url.pathname.startsWith("/admin") || url.pathname === "/healthz") return;
  // 항상 서버 최신본을 먼저 쓰고, 연결이 안 될 때만 저장본을 쓴다(업데이트가 바로 보이게).
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? "/" : req, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(req.mode === "navigate" ? "/" : req)) ?? Response.error()),
  );
});
