/* DurianSmart service worker – ใช้งานแบบออฟไลน์ในสวน */
const CACHE = 'duriansmart-v1';
const CORE = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/config.js', './js/utils.js', './js/demo.js', './js/api.js', './js/pages.js', './js/camera.js', './js/reports.js', './js/app.js',
  './assets/logo.jpg', './assets/icon-192.png', './assets/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // ไม่แคช API ของ Google Apps Script (ข้อมูลเรียลไทม์)
  if (url.hostname.includes('script.google') || url.hostname.includes('googleusercontent.com') && url.pathname.includes('macros')) return;
  if (url.origin === location.origin) {
    // ไฟล์ของแอป: ใช้เครือข่ายก่อน (ได้เวอร์ชันล่าสุด) ถ้าไม่มีสัญญาณใช้แคช
    e.respondWith(fetch(req).then((res) => {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => { }); return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))));
    return;
  }
  // ไลบรารี CDN / ฟอนต์ / รูป: ใช้แคชก่อน
  e.respondWith(caches.match(req).then((cached) => cached || fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => { }); }
    return res;
  }).catch(() => cached)));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => cs.length ? cs[0].focus() : self.clients.openWindow('./#/reminders')));
});
