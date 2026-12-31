import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';
import {
  checkServiceWorkerUpdates,
  updateServiceWorkersAndReload,
} from './lib/chunkReload.ts';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void updateServiceWorkersAndReload();
  });

  (window as unknown as {gm_authFailure?: () => void}).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    origConsoleError.apply(console, args);
    const msg = args.map((a) => String(a)).join(' ');
    if (
      msg.includes('OverQuotaMapError') ||
      msg.includes('QuotaExceededError')
    ) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };

  if ('serviceWorker' in navigator) {
    if (import.meta.env.DEV) {
      void navigator.serviceWorker.getRegistrations().then((regs) => {
        for (const reg of regs) {
          void reg.unregister();
        }
      });
    } else {
      const CLEAN_KEY = 'gb-img-cache-clean-v4';
      if ('caches' in window && localStorage.getItem(CLEAN_KEY) !== '1') {
        Promise.all(
          [
            'product-cdn-images-cache',
            'local-product-images-cache',
            'product-images-manifest-cache',
            'image-proxy-cache',
            'gb-online-image-index-v6',
          ].map((n) => caches.delete(n))
        ).finally(() => localStorage.setItem(CLEAN_KEY, '1'));
      }
      let hasReloadedOnSwUpdate = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hasReloadedOnSwUpdate) return;
        hasReloadedOnSwUpdate = true;
        window.location.reload();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void checkServiceWorkerUpdates();
        }
      });
      registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          window.setInterval(() => {
            void registration.update();
          }, 30 * 60 * 1000);
        },
      });
    }
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

if (typeof window !== 'undefined') {
  (window as Window & {__gbDismissSplash?: () => void}).__gbDismissSplash?.();
}
