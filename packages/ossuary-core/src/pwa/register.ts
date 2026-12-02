// Registers the service worker in production builds only. If it fails, the app still works online.
// The worker skips waiting and claims open pages, so a new build takes over at once; the page an older build was
// serving then reloads once, so a returning visitor never stays on an old build. A first visit does not reload.

// Vite replaces import.meta.env.PROD at build time; this is the one part of vite/client the core reads.
declare global {
  interface ImportMetaEnv {
    PROD: boolean;
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

export function registerSw(reload: () => void = () => location.reload()): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadController = navigator.serviceWorker.controller !== null;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
