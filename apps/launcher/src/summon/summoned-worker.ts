// The worker of summoned.html. It is scoped to that one page, so the launcher and the summon page never have a worker.
// The core worker answers every navigation with ./index.html, which here would be the launcher, so this one answers with
// ./summoned.html. A navigation to summoned.html?app=<id> is the same cached page for any id: the id is read by the page.
import type { Precache } from '../../../../packages/ossuary-core/src/pwa/precache.ts';
import type { WorkerScope } from '../../../../packages/ossuary-core/src/pwa/worker.ts';

const PAGE = './summoned.html';
/** The cache names of this worker start with this, so an older build can be told from another app's cache. */
const PREFIX = 'summoned-';

const handles = (request: Request, origin: string): boolean => request.method === 'GET' && new URL(request.url).origin === origin;

export function startSummonedWorker(scope: WorkerScope, precache: Precache): void {
  scope.addEventListener('install', (e) => {
    e.waitUntil(scope.caches.open(precache.cacheName).then((c) => c.addAll(precache.urls)).then(() => scope.skipWaiting()));
  });
  scope.addEventListener('activate', (e) => {
    e.waitUntil(
      scope.caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== precache.cacheName).map((k) => scope.caches.delete(k))))
        .then(() => scope.clients.claim()),
    );
  });
  scope.addEventListener('fetch', (e) => {
    if (!handles(e.request, scope.location.origin)) return;
    e.respondWith(respond(scope, precache, e.request));
  });
}

async function respond(scope: WorkerScope, precache: Precache, request: Request): Promise<Response> {
  const cache = await scope.caches.open(precache.cacheName);
  // A Vary header from the preview server must not turn a hit into a miss.
  const hit = await cache.match(request.mode === 'navigate' ? PAGE : request, { ignoreVary: true });
  return hit ?? scope.fetch(request);
}
