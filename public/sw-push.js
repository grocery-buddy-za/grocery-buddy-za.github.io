self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {
      body: event.data
        ? event.data.text()
        : 'A tracked product dropped below your target price.',
    };
  }

  const title = payload.title || 'Grocery Buddy ZA Price Drop';
  const options = {
    body:
      payload.body ||
      'A tracked special is now below your target price.',
    icon: '/icon-192.png',
    badge: '/icon-48.png',
    tag:
      payload.tag ||
      (payload.productId ? `price-drop-${payload.productId}` : 'price-drop'),
    renotify: true,
    data: {
      url: payload.url || '/?view=specials',
      productId: payload.productId || null,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || '/?view=specials';

  event.waitUntil(
    self.clients
      .matchAll({type: 'window', includeUncontrolled: true})
      .then((clients) => {
        for (const client of clients) {
          if ('focus' in client) {
            client.postMessage({
              type: 'gb-open-product',
              productId: data.productId || null,
              url: targetUrl,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
