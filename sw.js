/* DurianSmart service worker – ใช้งานแบบออฟไลน์ในสวน */
const CACHE = 'duriansmart-v16';
const CORE = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/config.js', './js/utils.js', './js/demo.js', './js/api.js', './js/weather.js', './js/pages.js', './js/vision.js', './js/diseases.js', './js/camera.js', './js/reports.js', './js/expenses.js', './js/app.js',
  './assets/logo.jpg', './assets/icon-192.png', './assets/icon-512.png'
];
// ไลบรารี/ฟอนต์/รูปที่แคชได้ (ใช้แคชก่อน)
const STATIC_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com', 'cdn.sheetjs.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'lh3.googleusercontent.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const put = (req, res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => { }); };

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // ไฟล์ของแอป: ใช้เครือข่ายก่อน (ได้เวอร์ชันล่าสุด) ถ้าไม่มีสัญญาณใช้แคช
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => { if (res.ok) put(req, res); return res; })
      .catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))));
    return;
  }
  if (STATIC_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') put(req, res);
      return res;
    }).catch(() => cached)));
  }
  // อื่นๆ (Google Apps Script, สภาพอากาศ): ใช้เครือข่ายเสมอ ไม่แคช
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => cs.length ? cs[0].focus() : self.clients.openWindow('./#/reminders')));
});
