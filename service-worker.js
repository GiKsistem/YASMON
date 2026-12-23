// Service worker untuk YASMON AUTOMOTIVE INDONESIA - Sistem Penjualan
// Menyimpan file aplikasi di cache supaya bisa dibuka tanpa internet.
// PENTING: Ini hanya meng-cache TAMPILAN aplikasi (HTML/ikon), BUKAN data
// transaksi. Data transaksi tetap harus disimpan lewat tombol
// "Download Backup (.json)" di menu Pengaturan aplikasi.

const CACHE_NAME = 'yasmon-pos-cache-v4';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Strategi: network-first untuk index.html (biar update terbaru selalu dicoba
// diambil dulu), cache-first untuk file lain (ikon, manifest, font).
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.url.endsWith('.mp4')) return; // video diambil langsung oleh browser, tidak di-cache

  const isHTML = req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html');

  if (isHTML) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const resClone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          return res;
        })
        .catch(() => caches.match(req).then((res) => res || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          const resClone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          return res;
        })
        .catch(() => cached);
    })
  );
});
