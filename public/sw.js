const CACHE_NAME = 'campusvault-cache-v1';
const APP_SHELL = ['/', '/index.html', '/manifest.json', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => undefined);
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || payload.type !== 'SHOW_NOTIFICATION') return;

  const { title, body, tag, assignmentId, kind } = payload;
  const actions =
    kind === 'deadline' || kind === 'incomplete'
      ? [
          { action: 'complete', title: '完了にする' },
          { action: 'open', title: '確認する' },
        ]
      : [{ action: 'open', title: '開く' }];

  event.waitUntil(
    self.registration.showNotification(title || 'CampusVault 通知', {
      body: body || '',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: tag || `campusvault-${Date.now()}`,
      renotify: true,
      requireInteraction: kind === 'deadline',
      data: { assignmentId, kind, url: '/' },
      actions,
    })
  );
});

self.addEventListener('push', (event) => {
  let data = { title: 'CampusVault リマインダー', body: '課題の提出期限を確認してください。' };
  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch {
    if (event.data) {
      data.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: data.tag || 'campusvault-push',
      data: { url: '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action;
  const data = notification.data || {};
  notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (action === 'complete' && data.assignmentId) {
        for (const client of clients) {
          client.postMessage({ type: 'COMPLETE_ASSIGNMENT', assignmentId: data.assignmentId });
        }
      }

      if (clients.length > 0) {
        const targetClient = clients[0];
        if ('focus' in targetClient) {
          return targetClient.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(data.url || '/');
      }
      return undefined;
    })
  );
});
