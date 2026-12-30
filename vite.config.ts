import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA, type ManifestOptions} from 'vite-plugin-pwa';

export const pwaManifest: Partial<ManifestOptions> = {
  id: '/',
  name: 'Grocery Buddy ZA',
  short_name: 'GroceryZA',
  description:
    'Budget-first South African grocery comparison across Checkers, Shoprite, Pick n Pay, Woolworths, SPAR, Makro, Dis-Chem and Clicks, with a budget planner, stokvel planner, pantry and AI meal ideas.',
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
      name: 'My List',
      short_name: 'My List',
      description: 'Build your budget-first shopping list',
      url: '/?view=buddy',
      icons: [{src: '/icon-192.png', sizes: '192x192', type: 'image/png'}],
    },
    {
      name: 'Browse Specials',
      short_name: 'Specials',
      description: 'Compare Checkers, Shoprite, Pick n Pay, Woolworths, SPAR, Makro, Dis-Chem and Clicks specials',
      url: '/?view=specials',
      icons: [{src: '/icon-192.png', sizes: '192x192', type: 'image/png'}],
    },
    {
      name: 'Budget Mode',
      short_name: 'Budget Mode',
      description: 'Set a budget and build a basket that fits it',
      url: '/?view=buddy&open=budget',
      icons: [{src: '/icon-192.png', sizes: '192x192', type: 'image/png'}],
    },
    {
      name: 'Ask Buddy',
      short_name: 'Ask Buddy',
      description: 'Ask for meal ideas and quick price checks',
      url: '/?open=ask',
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
};

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeManifestIcons: false,
        includeAssets: [
          'favicon.ico',
          'favicon.svg',
          'icon-48.png',
          'icon-192.png',
          'apple-touch-icon.png',
          'placeholder.png',
          'store-checkers.png',
          'store-pnp.png',
          'store-shoprite.png',
          'store-woolworths.svg',
          'store-makro.svg',
          'store-dischem.svg',
          'store-clicks.svg',
          'store-takealot.svg',
          'privacy.html',
          'delete-account.html',
          'splash.js',
        ],
        manifest: pwaManifest,
        workbox: {
          importScripts: ['sw-cleanup.js', 'sw-push.js'],
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          globPatterns: [
            'index.html',
            'assets/index-*.css',
            'assets/index-*.js',
            'assets/vendor-*.js',
            'assets/rolldown-runtime-*.js',
            'assets/categories-*.js',
            'assets/format-*.js',
          ],
          globIgnores: [
            '**/og-preview.png',
            '**/screenshot-mobile.png',
            '**/screenshot-mobile-compare.png',
            '**/icon-512.png',
            '**/icon-maskable-512.png',
            'assets/aistudio/**',
            'img/**',
            '**/catalogue-*.webp',
            '**/catalogue-*.jpg',
            '**/firebase-*.js',
            '**/barcode-*.js',
            '**/orderPdf-*.js',
            '**/mealPlanPdf-*.js',
            '**/html2canvas-*.js',
            '**/index.es-*.js',
            '**/purify.es-*.js',
            '**/jspdf*.js',
            '**/ContentStudioPage-*.js',
            '**/ImageFinderPage-*.js',
            '**/MetricsPage-*.js',
            '**/BasketIndexPage-*.js',
            '**/BuddyView-*.js',
            '**/SpecialsView-*.js',
            '**/OrderView-*.js',
            '**/PantryMealBuddyView-*.js',
            '**/StokvelView-*.js',
            '**/SaveTechCacheView-*.js',
            '**/BarcodeScannerModal-*.js',
            '**/ReceiptScannerModal-*.js',
          ],
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/__\//,
            /^\/\.well-known\//,
            /^\/privacy\.html$/,
            /^\/delete-account\.html$/,
          ],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/[^/]+\.js$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'lazy-js-chunks-cache',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /\/catalogue(?:-top|-today|-index|-shop-[a-z]+|-cat-[a-z]+)?\.json$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'catalogue-json-cache',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 48,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/price-history\/[a-z0-9-]+\.json$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'price-history-cache',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/product-images(?:-(?:brand-[a-z0-9]+|brand|[a-z]+-[a-z0-9]+|[a-z]+))?\.json$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'product-images-manifest-cache',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              // Product photos on GitHub Pages only get a 10 minute browser cache, so keep them here.
              // CORS mode avoids opaque responses, which use up the phone's storage quota very fast.
              urlPattern: /^https:\/\/shampollionn\.github\.io\/grocery-buddy-za-product-images\/.+\.(?:webp|jpe?g|png)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'hosted-product-images-cache',
                fetchOptions: {mode: 'cors', credentials: 'omit'},
                expiration: {
                  maxEntries: 800,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                  purgeOnQuotaError: true,
                },
                cacheableResponse: {
                  statuses: [200],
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
                  statuses: [200],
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
                  statuses: [200],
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
      watch:
        process.env.DISABLE_HMR === 'true'
          ? null
          : {
              ignored: [
                '**/public/img/**',
                '**/public/assets/**',
                '**/.playwright-cli/**',
                '**/dist/**',
              ],
            },
    },
  };
});
