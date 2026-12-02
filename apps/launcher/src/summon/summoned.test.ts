// @vitest-environment happy-dom
// summoned.html: reads ?app=<id>, loads the saved spec and mounts the bone-forge template app with it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../../../packages/ossuary-core/node_modules/fake-indexeddb/auto';
import { IDBFactory } from '../../../../packages/ossuary-core/node_modules/fake-indexeddb';
import type { BoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { validateItem } from '../../../../packages/ossuary-core/src/schema/index.ts';
import type { AppDeps } from '../../../../tools/bone-forge/template/src/app';
import { buildSpec } from './build-spec';
import { palettes, presets } from './presets';
import { buildSamples } from './samples';
import { type SpecStorage, saveSpec, savedKey } from './saved';
import { appIdFrom, startSummoned } from './summoned';

function specFor(name: string, preset = 0): BoneSpec {
  const r = buildSpec({ name, lifespans: presets[preset]?.lifespans ?? [], motif: 'ghost', palette: palettes[1]?.id ?? 'spectral' });
  if (!r.spec) throw new Error(r.issues.join('; '));
  return r.spec;
}

function memory(): SpecStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const clock = () => new Date(2026, 11, 1, 9, 30);
const fakeMount = () => vi.fn(async (_root: HTMLElement, _deps: AppDeps) => ({ close() {} }));

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
  document.body.replaceChildren(root);
});
afterEach(() => {
  document.body.replaceChildren();
  document.title = '';
});

const note = () => root.querySelector('oss-note');
const noteText = () => note()?.getAttribute('text');
const link = () => root.querySelector<HTMLAnchorElement>('a');

describe('appIdFrom', () => {
  it('reads the app id from the query', () => {
    expect(appIdFrom('?app=passport')).toBe('passport');
    expect(appIdFrom('?x=1&app=gym-pass')).toBe('gym-pass');
    expect(appIdFrom('?app=a&app=b')).toBe('a');
  });

  it('gives nothing for a missing or empty id', () => {
    for (const search of ['', '?', '?app=', '?apps=passport', '?other=1']) expect(appIdFrom(search), search).toBeUndefined();
  });
});

describe('summoned page: no app to show', () => {
  const message = 'This app could not be found on this device';

  it.each([
    ['no ?app=', ''],
    ['an id with nothing saved', '?app=ghost-town'],
  ])('shows the error note and a link to summon.html, and mounts nothing, for %s', async (_what, search) => {
    const mount = fakeMount();
    const app = await startSummoned(root, { search, storage: memory(), mount, clock });
    expect(app).toBeUndefined();
    expect(mount).not.toHaveBeenCalled();
    expect(note()?.getAttribute('tone')).toBe('error');
    expect(noteText()).toBe(message);
    expect(link()?.getAttribute('href')).toBe('summon.html');
    expect(link()?.textContent).toBe('Raise an app');
  });

  it('shows the same note for a saved value that is not a valid spec', async () => {
    const storage = memory();
    storage.setItem(savedKey('broken'), JSON.stringify({ id: 'broken', name: 'No lifespans' }));
    const mount = fakeMount();
    await startSummoned(root, { search: '?app=broken', storage, mount, clock });
    expect(mount).not.toHaveBeenCalled();
    expect(noteText()).toBe(message);
  });

  it('keeps one note on the page when asked twice', async () => {
    await startSummoned(root, { search: '', storage: memory(), mount: fakeMount(), clock });
    await startSummoned(root, { search: '', storage: memory(), mount: fakeMount(), clock });
    expect(root.querySelectorAll('oss-note')).toHaveLength(1);
  });
});

describe('summoned page: an app to run', () => {
  it('mounts the template app with the spec that ?app= names, and the clock and ids', async () => {
    const storage = memory();
    const passport = specFor('Passport');
    const gym = specFor('Gym pass', 1);
    saveSpec(passport, storage);
    saveSpec(gym, storage);
    const mount = fakeMount();
    const newId = () => 'an-id';
    const app = await startSummoned(root, { search: '?app=gym-pass', storage, mount, clock, newId });
    expect(app).toBeDefined();
    expect(mount).toHaveBeenCalledTimes(1);
    const [where, deps] = mount.mock.calls[0] ?? [];
    expect(where).toBe(root);
    expect(deps?.spec?.id).toBe('gym-pass');
    expect(deps?.spec?.lifespans).toHaveLength(2);
    expect(deps?.clock).toBe(clock);
    expect(deps?.newId).toBe(newId);
    expect(note()).toBeNull();
  });

  it('names the page after the app', async () => {
    const storage = memory();
    saveSpec(specFor('Passport'), storage);
    await startSummoned(root, { search: '?app=passport', storage, mount: fakeMount(), clock });
    expect(document.title).toBe('Passport');
  });

  it('runs an app whose spec could only be kept in memory', async () => {
    const blocked: SpecStorage = {
      getItem() {
        throw new DOMException('blocked', 'SecurityError');
      },
      setItem() {
        throw new DOMException('blocked', 'SecurityError');
      },
    };
    saveSpec(specFor('Held in memory'), blocked);
    const mount = fakeMount();
    await startSummoned(root, { search: '?app=held-in-memory', storage: blocked, mount, clock });
    expect(mount.mock.calls[0]?.[1].spec?.name).toBe('Held in memory');
  });

  it('passes three samples built from the spec, dated from the day it is given', async () => {
    const storage = memory();
    const spec = specFor('Passport');
    saveSpec(spec, storage);
    const mount = fakeMount();
    await startSummoned(root, { search: '?app=passport', storage, mount, clock });
    const samples = mount.mock.calls[0]?.[1].samples;
    expect(samples).toBeTypeOf('function');
    const items = samples?.('2026-12-01') ?? [];
    expect(items).toEqual(buildSamples(spec, '2026-12-01'));
    expect(items).toHaveLength(3);
    // They are named for the app the visitor raised.
    expect(items.map((i) => i.name)).toEqual(['My passport', 'Spare passport', 'Old passport']);
  });

  it('gives the template samples it can store for the very spec it mounts, for every preset', async () => {
    for (const [i, p] of presets.entries()) {
      const storage = memory();
      const spec = specFor(p.name, i);
      saveSpec(spec, storage);
      const mount = fakeMount();
      await startSummoned(root, { search: `?app=${spec.id}`, storage, mount, clock });
      const deps = mount.mock.calls[0]?.[1];
      const items = deps?.samples?.('2026-12-01') ?? [];
      expect(items, p.name).toHaveLength(3);
      for (const item of items) expect(validateItem(deps?.spec as BoneSpec, item).ok, p.name).toBe(true);
    }
  });

  it('mounts the real template app with it: its name, its labels and its add button', async () => {
    const storage = memory();
    saveSpec(specFor('Passport'), storage);
    // This test looks at the empty state, so this app counts as visited and gets no samples.
    localStorage.setItem('ossuary:passport:visited', '1');
    const app = await startSummoned(root, { search: '?app=passport', storage, clock, newId: () => 'id-1', indexedDB: new IDBFactory() });
    try {
      expect(root.querySelector('oss-shell')).not.toBeNull();
      expect(root.querySelector('h1')?.textContent).toBe('Passport');
      expect(root.querySelector('.bone-hero p')?.textContent).toBe('Add your first item to watch its passport count down.');
      expect(root.querySelector('oss-list')).not.toBeNull();
    } finally {
      app?.close();
    }
  });
});
