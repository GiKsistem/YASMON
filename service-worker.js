// Service worker untuk YASMON AUTOMOTIVE INDONESIA - Sistem Penjualan
// Menyimpan file aplikasi di cache supaya bisa dibuka tanpa internet.
// PENTING: Ini hanya meng-cache TAMPILAN aplikasi (HTML/ikon), BUKAN data
// transaksi. Data transaksi tetap harus disimpan lewat tombol
// "Download Backup (.json)" di menu Pengaturan aplikasi.

const CACHE_NAME = 'yasmon-pos-cache-v6';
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
  if (req.url.endsWith('.mp4')) { // video disimpan di HP supaya pembukaan berikutnya cepat
    event.respondWith(videoDariCache(event));
    return;
  }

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
          if (res.ok || res.type === 'opaque') { // jangan simpan balasan "file tidak ditemukan"
            const resClone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return res;
        })
        .catch(() => cached);
    })
  );
});

// Pertama kali: video diputar dari internet sambil disimpan. Berikutnya: diambil dari HP.
// Browser meminta video per potongan (Range), jadi potongannya dibuat dari file simpanan.
async function videoDariCache(event) {
  const req = event.request;
  const cache = await caches.open(CACHE_NAME);
  const simpanan = await cache.match(req.url);
  if (!simpanan) {
    event.waitUntil(
      fetch(req.url).then((res) => (res.status === 200 ? cache.put(req.url, res) : null)).catch(() => {})
    );
    return fetch(req);
  }
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!range || (!range[1] && !range[2])) return simpanan;
  const blob = await simpanan.blob();
  const awal = range[1] ? Number(range[1]) : Math.max(0, blob.size - Number(range[2]));
  const akhir = range[1] && range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1;
  return new Response(blob.slice(awal, akhir + 1), {
    status: 206,
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Range': `bytes ${awal}-${akhir}/${blob.size}`,
      'Content-Length': String(akhir - awal + 1),
      'Accept-Ranges': 'bytes'
    }
  });
}
