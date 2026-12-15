self.addEventListener('activate', (e) => {
  e.waitUntil(
    Promise.all(
      [
        'product-cdn-images-cache',
        'local-product-images-cache',
        'image-proxy-cache',
      ].map((n) => caches.delete(n))
    )
  );
});
