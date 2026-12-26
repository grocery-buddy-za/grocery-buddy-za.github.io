self.addEventListener('activate', (e) => {
  e.waitUntil(
    Promise.all(
      [
        'product-cdn-images-cache',
        'local-product-images-cache',
        'product-images-manifest-cache',
        'image-proxy-cache',
        'gb-online-image-index-v6',
      ].map((n) => caches.delete(n))
    )
  );
});
