// public/sw.js — SARH Lounge PWA Service Worker
const CACHE_NAME = 'sarh-lounge-pwa-v1';
const RUNTIME_CACHE = 'sarh-lounge-runtime-v1';

const PRECACHE_URLS = [
    '/lounge',
    '/login',
    '/manifest.webmanifest',
    '/icon.png',
    '/brand/sarh-icon.svg'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE_NAME)
            .then(async (cache) => {
                await Promise.allSettled(
                    PRECACHE_URLS.map((url) =>
                        cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
                    )
                );
            })
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== CACHE_NAME && key !== RUNTIME_CACHE)
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

const isStaticAsset = (pathname) =>
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/brand/') ||
    pathname === '/icon.png' ||
    pathname === '/favicon.ico' ||
    pathname === '/manifest.webmanifest' ||
    /\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff2?|ttf)$/i.test(pathname);

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // عدم التدخل في مسارات الـ API (تُدار عبر IndexedDB Sync Engine)
    if (url.pathname.startsWith('/api/')) return;

    // 1. تنقلات الصفحات (HTML): Network-First مع Fallback من الكاش عند انقطاع النت
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    if (response && response.ok && response.type === 'basic') {
                        const copy = response.clone();
                        caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy)).catch(() => null);
                    }
                    return response;
                })
                .catch(async () => {
                    const cachedExact = await caches.match(request);
                    if (cachedExact) return cachedExact;

                    const cachedPathname = await caches.match(url.pathname);
                    if (cachedPathname) return cachedPathname;

                    const cachedLounge = await caches.match('/lounge');
                    if (cachedLounge) return cachedLounge;

                    const cachedLogin = await caches.match('/login');
                    if (cachedLogin) return cachedLogin;

                    return new Response(
                        '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><body style="background:#020617;color:#f8fafc;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center"><div><h2>صَرْح Lounge — غير متصل بالإنترنت</h2><p>يرجى الاتصال بالإنترنت لمرة واحدة لفتح هذه الصفحة ثم العمل أوفلاين.</p></div></body></html>',
                        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
                    );
                })
        );
        return;
    }

    // 2. الملفات الثابتة (JS/CSS/Images/Fonts): Cache-First مع تحديث خلفي
    if (isStaticAsset(url.pathname)) {
        event.respondWith(
            caches.match(request).then((cached) => {
                const networkFetch = fetch(request)
                    .then((response) => {
                        if (response && response.ok && response.type === 'basic') {
                            const copy = response.clone();
                            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy)).catch(() => null);
                        }
                        return response;
                    })
                    .catch(() => cached);

                return cached || networkFetch;
            })
        );
        return;
    }

    // 3. طلبات Next.js RSC/Data الأخرى: Network-First مع Fallback من الكاش
    event.respondWith(
        fetch(request)
            .then((response) => {
                if (response && response.ok && response.type === 'basic') {
                    const copy = response.clone();
                    caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy)).catch(() => null);
                }
                return response;
            })
            .catch(() => caches.match(request))
    );
});

// Web Push Notifications (SARH Go)
self.addEventListener('push', (event) => {
    let data = { title: 'صَرْح جو — SARH Go', body: 'عرض جديد متاح الآن في أسوان!', url: '/riders/order' };
    try {
        if (event.data) {
            const parsed = event.data.json();
            data = { ...data, ...parsed };
        }
    } catch {
        if (event.data) data.body = event.data.text();
    }
    event.waitUntil(
        self.registration.showNotification(data.title, {
            body: data.body,
            icon: '/icon.png',
            badge: '/icon.png',
            dir: 'rtl',
            lang: 'ar',
            vibrate: [200, 100, 200],
            data: { url: data.url || '/riders/order' }
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = (event.notification.data && event.notification.data.url) || '/riders/order';
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if (client.url.includes('/riders/order') && 'focus' in client) {
                    return client.focus();
                }
            }
            if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
        })
    );
});
