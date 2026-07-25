// Service Worker — ຮອງຮັບໃຊ້ງານຕອນເນັດຫຼຸດ (offline-friendly)
// ຍຸດທະສາດ: navigation = network-first (ອອນລາຍໄດ້ຂໍ້ມູນສົດສະເໝີ, ຫຼຸດຄ່ອຍ fallback),
//           static asset = stale-while-revalidate, /api = ບໍ່ cache ເລີຍ (ກັນຂໍ້ມູນເກົ່າ)
const CACHE = "app-v1";
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // ຂໍ້ມູນ/auth: ບໍ່ແຕະ cache — ໃຫ້ຜ່ານ network ຕາມປົກກະຕິ (ກັນຂໍ້ມູນຄ້າງ)
  if (url.pathname.startsWith("/api/")) return;

  // ເປີດໜ້າ (navigation): network-first → ຖ້າເນັດຫຼຸດ ສະແດງໜ້າ offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        async () =>
          (await caches.match(OFFLINE_URL)) ||
          new Response("Offline", { status: 503 })
      )
    );
    return;
  }

  // ໄຟລ໌ static (JS/CSS/ຮູບ/ຟອນ): ໃຊ້ cache ກ່ອນ ແລ້ວອັບເດດເບື້ອງຫຼັງ
  const isStatic =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:css|js|woff2?|ttf|otf|png|jpe?g|svg|webp|ico)$/.test(url.pathname);
  if (isStatic) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res && res.status === 200) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
