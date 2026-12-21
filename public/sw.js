/*
 * EPR service worker: lets the app open without a connection, and shows push notifications.
 *
 * Pages and the app's files are served from the network when there is one, and the last copy
 * is kept so the app still opens offline. Calls to the API are never cached here: the app
 * keeps its own copies of the lists it needs (lib/offline.ts), and records saved offline wait
 * in its outbox. Change VERSION to drop old copies after a release.
 */
const VERSION = 'epr-v1';
const START = ['/phone', '/manifest.webmanifest', '/epr/icon.png', '/epr/logo.png'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(VERSION)
            .then((cache) => Promise.all(START.map((url) => cache.add(new Request(url, { credentials: 'same-origin' })).catch(() => undefined))))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    // Only this app's own pages and files; the API (another origin) is left alone.
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/_next/webpack-hmr')) return;

    const immutable = url.pathname.startsWith('/_next/static/');
    if (immutable) {
        // Built files never change under the same name: the kept copy is always right.
        event.respondWith(
            caches.match(req).then((hit) => hit || fetch(req).then((res) => keep(req, res))),
        );
        return;
    }

    event.respondWith(
        fetch(req)
            .then((res) => keep(req, res))
            .catch(() =>
                caches.match(req, { ignoreSearch: req.mode === 'navigate' })
                    .then((hit) => hit || (req.mode === 'navigate' ? caches.match('/phone') : undefined))
                    .then((hit) => hit || Response.error()),
            ),
    );
});

function keep(req, res) {
    if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(VERSION).then((cache) => cache.put(req, copy)).catch(() => undefined);
    }
    return res;
}

// ── Push notifications
self.addEventListener('push', function (event) {
    if (!event.data) {
        return;
    }

    let data;
    try {
        data = event.data.json();
    } catch (e) {
        console.error('Error parsing push data:', e);
        data = {
            title: 'New Notification',
            body: event.data.text(),
        };
    }

    const options = {
        body: data.body,
        icon: data.icon || '/epr/icon.png',
        badge: data.badge || '/epr/icon.png',
        vibrate: [200, 100, 200],
        data: data.data || {},
        tag: data.tag || 'notification',
        requireInteraction: false,
        timestamp: data.timestamp || Date.now(),
    };

    event.waitUntil(
        self.registration.showNotification(data.title, options)
    );
});

self.addEventListener('notificationclick', function (event) {
    event.notification.close();

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
            // If a window is already open, focus it
            for (let i = 0; i < clientList.length; i++) {
                const client = clientList[i];
                if (client.url.includes(self.location.origin) && 'focus' in client) {
                    return client.focus();
                }
            }
            // Otherwise, open a new window
            if (clients.openWindow) {
                return clients.openWindow('/');
            }
        })
    );
});
