// The worker of summoned.html: precache the page and what it loads, answer a navigation to the page with the cached page whatever
// its ?app= query, and touch nothing but same-origin GETs. Written against a fake worker scope, so no browser is needed.
import { describe, expect, it, vi } from 'vitest';
import { startSummonedWorker } from './summoned-worker';

const ORIGIN = 'https://site.test';
const BASE = `${ORIGIN}/ossuary/`;
const precache = { cacheName: 'summoned-0a1b2c3d', urls: ['./summoned.html', './assets/app-1.js', './assets/face-1.woff2'] };

type Handler = (event: { waitUntil?(p: Promise<unknown>): void; request?: Request; respondWith?(r: Promise<Response>): void }) => void;

function fakeScope() {
  const stores = new Map<string, Map<string, Response>>();
  const handlers = new Map<string, Handler>();
  const resolve = (u: string | Request) => new URL(typeof u === 'string' ? u : u.url, BASE).href;
  const cacheOf = (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return {
      addAll: async (urls: string[]) => void urls.forEach((u) => store.set(resolve(u), new Response(`cached ${u}`))),
      match: async (request: string | Request) => store.get(resolve(request))?.clone(),
    };
  };
  const fetched: string[] = [];
  const scope = {
    location: { origin: ORIGIN },
    caches: {
      open: async (name: string) => cacheOf(name),
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    },
    clients: { claim: vi.fn(async () => {}) },
    skipWaiting: vi.fn(async () => {}),
    fetch: async (request: Request) => (fetched.push(request.url), new Response('from the network')),
    addEventListener: (type: string, fn: Handler) => void handlers.set(type, fn),
  };
  startSummonedWorker(scope as never, precache);
  const lifecycle = async (type: 'install' | 'activate') => {
    let wait: Promise<unknown> = Promise.resolve();
    handlers.get(type)?.({ waitUntil: (p) => void (wait = p) });
    await wait;
  };
  const fetchOf = async (request: Request) => {
    let answer: Promise<Response> | undefined;
    handlers.get('fetch')?.({ request, respondWith: (r) => void (answer = r) });
    return answer ? (await answer).text() : undefined;
  };
  return { scope, stores, lifecycle, fetchOf, fetched };
}

/** A request as the worker reads it: a navigation has mode "navigate", which a Request cannot be built with. */
const navigation = (url: string) => ({ url, method: 'GET', mode: 'navigate' }) as unknown as Request;
const asset = (url: string, method = 'GET') => new Request(url, { method });

describe('the summoned page worker', () => {
  it('precaches the page and everything it loads on install, and takes over at once', async () => {
    const w = fakeScope();
    await w.lifecycle('install');
    expect([...(w.stores.get(precache.cacheName)?.keys() ?? [])]).toEqual(precache.urls.map((u) => new URL(u, BASE).href));
    expect(w.scope.skipWaiting).toHaveBeenCalled();
  });

  it('drops the caches of older builds of its own on activate, and no other cache', async () => {
    const w = fakeScope();
    w.stores.set('summoned-ffffffff', new Map());
    w.stores.set('pantry-reaper-0a1b2c3d', new Map());
    await w.lifecycle('install');
    await w.lifecycle('activate');
    expect([...w.stores.keys()].sort()).toEqual(['pantry-reaper-0a1b2c3d', precache.cacheName]);
    expect(w.scope.clients.claim).toHaveBeenCalled();
  });

  it('answers a navigation to summoned.html?app=<id> with the cached page, whatever the id, and never the network', async () => {
    const w = fakeScope();
    await w.lifecycle('install');
    for (const id of ['passport', 'gym-pass', 'x']) {
      expect(await w.fetchOf(navigation(`${BASE}summoned.html?app=${id}`))).toBe('cached ./summoned.html');
    }
    expect(w.fetched).toEqual([]);
  });

  it('answers a precached file from the cache, and goes to the network for any other same-origin GET', async () => {
    const w = fakeScope();
    await w.lifecycle('install');
    expect(await w.fetchOf(asset(`${BASE}assets/app-1.js`))).toBe('cached ./assets/app-1.js');
    expect(await w.fetchOf(asset(`${BASE}assets/other.js`))).toBe('from the network');
    expect(w.fetched).toEqual([`${BASE}assets/other.js`]);
  });

  it('leaves other origins and non-GET requests alone', async () => {
    const w = fakeScope();
    await w.lifecycle('install');
    expect(await w.fetchOf(asset('https://elsewhere.test/a.js'))).toBeUndefined();
    expect(await w.fetchOf(asset(`${BASE}assets/app-1.js`, 'POST'))).toBeUndefined();
  });
});
