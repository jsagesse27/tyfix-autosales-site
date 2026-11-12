// TyFix Admin service worker. Push only: no fetch handler, no offline cache.
// Registered from the admin with scope /admin, so the public site never gets it.

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  // Only ever open admin pages from a notification.
  const url = typeof data.url === 'string' && data.url.startsWith('/admin') ? data.url : '/admin';
  event.waitUntil(
    self.registration.showNotification(data.title || 'TyFix Admin', {
      body: data.body || '',
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      icon: '/icons/admin-192.png',
      badge: '/icons/admin-192.png',
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/admin', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const w of windows) {
        if (w.url.startsWith(self.location.origin + '/admin')) {
          await w.focus();
          if ('navigate' in w) await w.navigate(url);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
