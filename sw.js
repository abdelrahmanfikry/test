// sw.js — الموقع يفتح من غير نت بعد أول زيارة. الشبكة أولًا علشان التحديثات توصل، ولو مفيش نت: النسخة المحفوظة.
// كل المواقع على نفس الدومين (github.io) والكاش مشترك بينها، فاسم الكاش بمسار الموقع علشان مفيش موقع يمسح كاش التاني.
const PREFIX = 'pwa:' + self.location.pathname.replace(/[^/]*$/, '') + ':';
const CACHE = PREFIX + 'v6'; // زوّد الرقم مع أي تعديل في الملفات
const FILES = ["./", "index.html", "theme.css", "quiz-engine.css", "quiz.config.js", "questions.js", "quiz-engine.js", "icon.svg", "icon-192.png", "manifest.webmanifest", "fonts/body-ar-400.woff2", "fonts/body-ar-600.woff2", "fonts/body-la-400.woff2", "fonts/body-la-600.woff2", "fonts/display-ar.woff2", "fonts/display-la.woff2"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => {
    if (res.status === 200) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(r, copy))); }
    return res;
  }).catch(async () => {
    const c = await caches.open(CACHE), hit = await c.match(r, { ignoreSearch: true });
    return hit || (r.mode === 'navigate' && await c.match('./')) || Response.error();
  }));
});
