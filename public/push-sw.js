// push-sw.js — shows Web Push notifications (replaces firebase-messaging-sw.js).
// Payload from the Worker (worker/lib/push.js): { title, body, tag, data: { url } }.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch { msg = { body: event.data && event.data.text() }; }
  const title = msg.title || 'CadetCadre';
  const options = {
    body: msg.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: msg.tag || 'cadetcadre-push',
    data: msg.data || {},
  };
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const focused = windows.find((c) => c.focused && c.visibilityState === 'visible');
    if (focused) {
      // The open tab shows its own toast (src/lib/fcm.js onForegroundMessage).
      focused.postMessage({ type: 'push', payload: { notification: { title, body: options.body }, data: options.data } });
      return;
    }
    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || '/admin';
  const target = new URL(path, self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of windows) {
      if (new URL(c.url).origin === target.origin && 'focus' in c) {
        await c.focus();
        if ('navigate' in c) await c.navigate(target.href).catch(() => {});
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
