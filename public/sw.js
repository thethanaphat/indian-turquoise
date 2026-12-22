/* เก็บตัวแอปทั้งหมดไว้ในเครื่อง เล่นได้แม้ไม่มีเน็ต
   ใช้ร่วมแบบกับ Pathfill · เปลี่ยน CACHE_NAME เมื่อแก้ไฟล์นี้ */
const CACHE_NAME = 'indian-turquoise-shell-v1';
const SCOPE = self.registration.scope;
const INDEX_URL = new URL('index.html', SCOPE).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const response = await fetch(new Request(INDEX_URL, { cache: 'reload' }));
    if (!response.ok) throw new Error('Unable to cache app shell');
    const html = await response.clone().text();
    const cache = await caches.open(CACHE_NAME);
    await cache.put(INDEX_URL, response.clone());
    await cache.put(SCOPE, response.clone());
    const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
      .map((match) => new URL(match[1], INDEX_URL))
      .filter((url) => url.origin === self.location.origin)
      .map((url) => url.href);
    await cache.addAll([...new Set(assets)]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // หน้าเว็บ: ลองโหลดใหม่ก่อนเสมอ ได้เวอร์ชันล่าสุดทันทีที่มีเน็ต ไม่มีเน็ตค่อยใช้ของในเครื่อง
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(INDEX_URL, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(INDEX_URL)) || Response.error();
      }
    })());
    return;
  }

  // ไฟล์ใน assets/ มีชื่อเปลี่ยนตามเนื้อหาทุกครั้งที่ build ใช้ของในเครื่องได้เลยไม่มีวันเก่า
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && (url.pathname.includes('/assets/') || url.pathname.includes('/icons/') || url.pathname.endsWith('/manifest.webmanifest'))) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
