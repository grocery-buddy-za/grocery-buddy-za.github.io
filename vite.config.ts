import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  let appVersion = '1.0.0';
  try {
    const pkgRaw = fs.readFileSync(
      path.resolve(import.meta.dirname, 'package.json'),
      'utf8'
    );
    const parsed = JSON.parse(pkgRaw) as {version?: string};
    if (parsed.version && parsed.version !== '0.0.0') {
      appVersion = parsed.version;
    }
  } catch {
    // Fallback to default version
  }
  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon.svg',
          'icon-48.png',
          'icon-192.png',
          'apple-touch-icon.png',
          'store-checkers.png',
          'store-pnp.png',
          'store-shoprite.png',
          'store-woolworths.svg',
          'store-makro.svg',
          'store-dischem.svg',
          'store-clicks.svg',
          'privacy.html',
          'terms.html',
          'delete-account.html',
          'offline.html',
          '404.html',
          'splash.js',
        ],
        manifest: {
          id: '/',
          name: 'Grocery Buddy ZA',
          short_name: 'GroceryZA',
          description:
            'Budget-first South African shopping list planner, multi-shop specials comparison, pantry tracker, and AI meal planner.',
          theme_color: '#9E0B38',
          background_color: '#FAF9F6',
          display: 'standalone',
          orientation: 'any',
          prefer_related_applications: false,
          categories: ['shopping', 'food', 'lifestyle'],
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Browse Specials',
              short_name: 'Specials',
              description: 'Compare Checkers, PnP, Shoprite, Woolworths, Makro, Dis-Chem & Clicks specials',
              url: '/?view=specials',
              icons: [{src: '/icon-192.png', sizes: '192x192', type: 'image/png'}],
            },
            {
              name: 'Pantry & Meal Plan',
              short_name: 'Pantry',
              description: 'Scan pantry barcodes and generate budget meal plans',
              url: '/?view=pantry',
              icons: [{src: '/icon-192.png', sizes: '192x192', type: 'image/png'}],
            },
            {
              name: 'Shopping List',
              short_name: 'My List',
              description: 'Build your budget-first shopping list',
              url: '/?view=buddy',
              icons: [{src: '/icon-192.png', sizes: '192x192', type: 'image/png'}],
            },
          ],
          screenshots: [
            {
              src: '/og-preview.png',
              sizes: '1200x630',
              type: 'image/png',
              form_factor: 'wide',
              label: 'Grocery Buddy ZA multi-store specials and smart basket comparison',
            },
            {
              src: '/screenshot-mobile.png',
              sizes: '390x844',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'Grocery Buddy ZA mobile specials comparison',
            },
            {
              src: '/screenshot-mobile-compare.png',
              sizes: '390x844',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'Grocery Buddy ZA smart shopping list and quick price check',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: [
            '**/og-preview.png',
            '**/screenshot-mobile.png',
            '**/screenshot-mobile-compare.png',
            '**/icon-512.png',
            '**/icon-maskable-512.png',
            'assets/aistudio/**',
            'img/**',
          ],
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/__\//,
            /^\/\.well-known\//,
            /^\/privacy\.html$/,
            /^\/terms\.html$/,
            /^\/delete-account\.html$/,
            /^\/offline\.html$/,
            /^\/404\.html$/,
          ],
          runtimeCaching: [
            {
              urlPattern: /\/catalogue(?:-index|-cat-[a-z]+)?\.json$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'catalogue-json-cache',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 32,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/product-images\.json$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'product-images-manifest-cache',
                expiration: {
                  maxEntries: 4,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/img\/.+\.(?:webp|jpg|jpeg|png|svg)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'local-product-images-cache',
                expiration: {
                  maxEntries: 600,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/catalogue-(?:pnp|shoprite|checkers|woolworths|makro|dischem|clicks)\.(?:webp|jpg)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'store-flyer-covers-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/api\/image-proxy/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'image-proxy-cache',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern:
                /^https:\/\/(?:shampollionn\.github\.io\/grocery-buddy-za-product-images|cdn-prd-02\.pnp\.co\.za|media\.takealot\.com|images\.openfoodfacts\.org|catalog\.sixty60\.co\.za|cdn\.sixty60\.co\.za|assets\.woolworthsstatic\.co\.za|www\.dischem\.co\.za|clicks\.co\.za)\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'product-cdn-images-cache',
                expiration: {
                  maxEntries: 600,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const wellKnownSrc = path.resolve(import.meta.dirname, 'public/.well-known');
          const wellKnownDist = path.resolve(distDir, '.well-known');
          if (fs.existsSync(distDir) && fs.existsSync(wellKnownSrc)) {
            fs.cpSync(wellKnownSrc, wellKnownDist, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'disable-hmr-websocket-client',
        apply: 'serve',
        enforce: 'post',
        transform(code, id) {
          if (
            id.includes('vite/dist/client/client.mjs') ||
            id.endsWith('/@vite/client')
          ) {
            return code
              .replace(
                'ws.send(JSON.stringify(data));',
                'ws?.send(JSON.stringify(data));'
              )
              .replace(
                'async connect(handlers) {',
                'async connect() { return;'
              );
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'firebase';
            }
            if (id.includes('node_modules/@zxing')) {
              return 'barcode';
            }
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/') ||
              id.includes('node_modules/lucide-react/')
            ) {
              return 'vendor';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      hmr: false,
      ws: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
