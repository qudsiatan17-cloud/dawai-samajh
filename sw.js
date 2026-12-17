// Keeps the app's own files on the phone, so demo mode opens without internet.
// Increase VERSION whenever a file changes.
const VERSION = 'v11';
const FILES = ['./', 'index.html', 'css/style.css', 'js/logic.js', 'js/services.js', 'js/icons.js', 'js/demo.js', 'js/app.js',
  'manifest.webmanifest', 'assets/icon.svg', 'assets/icon-512.png', 'assets/sample-prescription.png',
  'assets/fonts/noto-nastaliq-urdu-arabic-400-normal.woff2', 'assets/fonts/noto-nastaliq-urdu-arabic-700-normal.woff2',
  'assets/fonts/noto-sans-latin-400-normal.woff2', 'assets/fonts/noto-sans-latin-700-normal.woff2'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  // Calls to Gemini are never stored.
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
