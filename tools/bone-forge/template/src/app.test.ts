// @vitest-environment happy-dom
// Runs against the placeholder bone.json. Not copied into generated apps.
import 'fake-indexeddb/auto';
import { openStore } from '@ossuary/core/store';
import { parseBoneSpec } from '@ossuary/core/schema';
import type { OssField } from '@ossuary/core/ui';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type App, type AppDeps, mountApp } from './app';
import { boneSpec } from './spec';

let app: App | undefined;
afterEach(() => {
  app?.close();
  app = undefined;
  document.body.replaceChildren();
  history.replaceState(null, '', location.pathname);
});

// Wed 18 Nov 2026, 09:30 local time.
const clock = () => new Date(2026, 10, 18, 9, 30);

function deps(indexedDB: IDBFactory = new IDBFactory(), extra: Partial<AppDeps> = {}): AppDeps {
  let ids = 0;
  return { indexedDB, clock, newId: () => `id-${++ids}`, download: vi.fn(), ...extra };
}

type Values = Record<string, string | number>;

async function seeded(...items: Values[]): Promise<IDBFactory> {
  const indexedDB = new IDBFactory();
  let n = 0;
  const opened = await openStore(boneSpec, { newId: () => `seed-${++n}`, nowIso: () => '2026-11-18T08:00:00.000Z', indexedDB });
  if (!opened.ok) throw new Error('store did not open');
  for (const values of items) {
    const r = await opened.value.create(values);
    if (!r.ok) throw new Error(`seed failed: ${JSON.stringify(r.error)}`);
  }
  opened.value.close();
  return indexedDB;
}

const sample: Values = { name: 'Blue box', note: 'Top shelf', started: '2026-11-10' };

const shadow = (el: Element | null | undefined, sel: string) => el?.shadowRoot?.querySelector(sel) ?? null;
const shadowAll = (el: Element | null | undefined, sel: string) => Array.from(el?.shadowRoot?.querySelectorAll(sel) ?? []);
const list = () => document.querySelector('oss-list');
const sheet = () => document.querySelector('oss-sheet');
const detail = () => document.querySelector<HTMLElement>('.bone-detail');
const toastText = () => shadow(document.querySelector('oss-toast'), '.toast span')?.textContent;
const toastUndo = () => shadow(document.querySelector('oss-toast'), '.toast button') as HTMLElement | null;
const primaryPill = () =>
  Array.from(document.querySelectorAll('oss-shell > oss-button[slot="primary"]')).filter((b) => !(b as HTMLElement).hidden) as HTMLElement[];
const sheetFields = () => shadowAll(sheet(), 'oss-field') as OssField[];

async function waitFor<T>(find: () => T | null | undefined, what = 'element'): Promise<T> {
  return vi.waitFor(() => {
    const v = find();
    if (v === null || v === undefined) throw new Error(`no ${what} yet`);
    return v;
  });
}

async function openItem(name: string): Promise<void> {
  const item = await waitFor(() => shadowAll(list(), 'oss-item').find((i) => shadow(i, '.title')?.textContent === name), name);
  (shadow(item, 'a') as HTMLElement).click();
  await vi.waitFor(() => expect(document.querySelector('.bone-detail:not([hidden]) h1')?.textContent).toBe(name));
}

function type(field: OssField | undefined, value: string): void {
  const input = shadow(field, 'input') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

describe('template app: home and add', () => {
  it('shows the shell named from the spec and the empty state, with no shell pill', async () => {
    app = await mountApp(document.body, deps());
    const shell = document.querySelector('oss-shell');
    expect(shadow(shell, '.wordmark')?.textContent).toBe(boneSpec.theme?.wordmark ?? boneSpec.name);
    const empty = await waitFor(() => shadow(list(), 'oss-empty'));
    expect(empty.getAttribute('kind')).toBe('empty');
    expect(document.querySelector('h1')?.textContent).toBe(boneSpec.name);
    expect(primaryPill()).toHaveLength(0);
  });

  it('adds an item through the sheet, with the start day prefilled to today', async () => {
    app = await mountApp(document.body, deps());
    const empty = await waitFor(() => shadow(list(), 'oss-empty'));
    (shadow(empty, 'oss-button[variant="primary"]') as HTMLElement).click();
    expect(sheetFields().map((f) => [f.field?.key, f.value])).toEqual([
      ['name', undefined],
      ['note', undefined],
      ['started', '2026-11-18'],
    ]);
    type(sheetFields()[0], 'Blue box');
    (shadow(sheet(), '.foot oss-button') as HTMLElement).click();
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(list()?.entries.map((e) => e.values)).toEqual([{ name: 'Blue box', started: '2026-11-18' }]);
    expect(toastText()).toBe('Added Blue box');
  });

  it('says how many countdowns end this week', async () => {
    app = await mountApp(document.body, deps(await seeded(sample, { name: 'Late one', started: '2026-10-22' })));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 2 || null);
    expect(document.querySelector('h1')?.textContent).toBe('1 ends this week');
    expect(document.querySelector('.bone-hero p')?.textContent).toBe('Late one: Window ends in 3 days.');
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Add item']);
  });
});

/** Remembers the first visit in memory, as localStorage would. */
function memory(): Pick<Storage, 'getItem' | 'setItem'> {
  const kept = new Map<string, string>();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
}
const note = () => document.querySelector('oss-note');
const twoSamples = () => [sample, { name: 'Late one', started: '2026-10-22' }];

describe('template app: first-visit samples', () => {
  it('adds the samples for today to an empty store once, named in a note above the list, not a toast', async () => {
    const indexedDB = new IDBFactory();
    const storage = memory();
    const samples = vi.fn(twoSamples);
    app = await mountApp(document.body, deps(indexedDB, { samples, storage }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 2 || null);
    expect(samples).toHaveBeenCalledWith('2026-11-18');
    expect(note()?.getAttribute('text')).toMatch(/^These are sample items/);
    expect(note()?.getAttribute('action')).toBe('Clear samples');
    expect(note()?.nextElementSibling).toBe(list());
    expect(toastText()).toBeUndefined();

    app.close();
    document.body.replaceChildren();
    app = await mountApp(document.body, deps(indexedDB, { samples, storage }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 2 || null);
    expect(note()).toBeNull();
  });

  it('Clear samples removes them and the note, and leaves the empty state', async () => {
    app = await mountApp(document.body, deps(new IDBFactory(), { samples: twoSamples, storage: memory() }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 2 || null);
    note()?.dispatchEvent(new CustomEvent('oss-action'));
    await waitFor(() => shadow(list(), 'oss-empty'));
    expect(list()?.entries).toHaveLength(0);
    expect(note()).toBeNull();
  });

  it('adds nothing to a store that already holds items', async () => {
    app = await mountApp(document.body, deps(await seeded(sample), { samples: twoSamples, storage: memory() }));
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(list()?.entries.map((e) => e.values.name)).toEqual(['Blue box']);
    expect(note()).toBeNull();
  });
});

describe('template app: backup', () => {
  it('opens from the shell nav and saves a backup file named from the spec id', async () => {
    const d = deps(await seeded(sample));
    app = await mountApp(document.body, d);
    await waitFor(() => shadow(list(), 'oss-item'));
    document.querySelector('oss-shell')?.dispatchEvent(new CustomEvent('oss-nav', { detail: { target: 'backup' } }));
    expect((document.querySelector('.bone-backup') as HTMLElement).hidden).toBe(false);
    expect((document.querySelector('.bone-home') as HTMLElement).hidden).toBe(true);
    (document.querySelector('[data-action="backup"]') as HTMLElement).click();
    await vi.waitFor(() => expect(d.download).toHaveBeenCalledTimes(1));
    expect(vi.mocked(d.download)?.mock.calls[0]?.[0]).toBe(`${boneSpec.id}-backup.json`);
    expect(toastText()).toBe('Backup file saved');
  });
});

describe('template app: detail', () => {
  it('shows the title, the summary fields, one card per lifespan and the trace', async () => {
    app = await mountApp(document.body, deps(await seeded(sample)));
    await openItem('Blue box');
    expect(detail()?.querySelector('.bone-meta')?.textContent).toBe('Top shelf');
    expect(detail()?.querySelectorAll('oss-lifespan')).toHaveLength(boneSpec.lifespans.length);
    expect(detail()?.querySelector('oss-trace')).not.toBeNull();
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Done']);
  });

  it('exports the item to a calendar file', async () => {
    const d = deps(await seeded(sample));
    app = await mountApp(document.body, d);
    await openItem('Blue box');
    (detail()?.querySelector('[data-action="calendar"]') as HTMLElement).click();
    expect(d.download).toHaveBeenCalledTimes(1);
    expect(vi.mocked(d.download)?.mock.calls[0]?.[0]).toMatch(/\.ics$/);
    expect(vi.mocked(d.download)?.mock.calls[0]?.[1]).toContain('BEGIN:VCALENDAR');
  });

  it('opens the edit sheet with the stored values', async () => {
    app = await mountApp(document.body, deps(await seeded(sample)));
    await openItem('Blue box');
    (detail()?.querySelector('[data-action="edit"]') as HTMLElement).click();
    expect(sheetFields().map((f) => f.value)).toEqual(['Blue box', 'Top shelf', '2026-11-10']);
  });

  it('marks an item done, with undo', async () => {
    app = await mountApp(document.body, deps(await seeded(sample)));
    await openItem('Blue box');
    primaryPill()[0]?.click();
    await vi.waitFor(() => expect(toastText()).toBe('Done with Blue box'));
    expect(list()?.entries).toHaveLength(0);
    expect(detail()?.hidden).toBe(true);
    toastUndo()?.click();
    await vi.waitFor(() => expect(list()?.entries.map((e) => e.values.name)).toEqual(['Blue box']));
  });

  it('offers the same detail actions as the apps: Add to calendar, then Edit, in one wrapping row', async () => {
    // The row both apps build in renderDetail (apps/*/src/app.ts): a calendar ghost pill, then an Edit ghost pill.
    // Removal is the primary pill ("Done"), as in the apps, so the row has no Remove.
    app = await mountApp(document.body, deps(await seeded(sample)));
    await openItem('Blue box');
    const rows = Array.from(detail()?.querySelectorAll('.bone-actions') ?? []);
    expect(rows).toHaveLength(1);
    const actions = Array.from(rows[0]?.children ?? []).map((b) => ({
      label: b.textContent,
      variant: b.getAttribute('variant'),
      icon: b.getAttribute('icon'),
      action: b.getAttribute('data-action'),
    }));
    expect(actions).toEqual([
      { label: 'Add to calendar', variant: 'ghost', icon: 'calendar', action: 'calendar' },
      { label: 'Edit', variant: 'ghost', icon: null, action: 'edit' },
    ]);
    expect(detail()?.querySelector('[data-action="remove"]')).toBeNull();
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Done']);
  });

  it('keeps live regions to the toast, polite, with no countdown inside', async () => {
    app = await mountApp(document.body, deps(await seeded(sample)));
    await openItem('Blue box');
    primaryPill()[0]?.click();
    await vi.waitFor(() => expect(toastText()).toBe('Done with Blue box'));
    const regions: Element[] = [];
    const walk = (root: Document | ShadowRoot) =>
      root.querySelectorAll('*').forEach((e) => {
        if (e.matches('[aria-live], [role="status"], [role="alert"]')) regions.push(e);
        if (e.shadowRoot) walk(e.shadowRoot);
      });
    walk(document);
    expect(regions.map((r) => (r.getRootNode() as ShadowRoot).host?.tagName.toLowerCase())).toEqual(['oss-toast']);
    expect(regions[0]?.getAttribute('aria-live')).toBe('polite');
    expect(regions[0]?.querySelector('time, .count, .value')).toBeNull();
  });
});

// A spec that is not bone.json: other names, labels, fields and two lifespans.
const passportSpec = (() => {
  const r = parseBoneSpec({
    id: 'passport-test',
    name: 'Passport desk',
    version: 1,
    entity: {
      titleField: 'holder',
      fields: [
        { key: 'holder', kind: 'text', label: 'Holder', required: true },
        { key: 'issued', kind: 'date', label: 'Issued on', required: true },
        { key: 'visa', kind: 'date', label: 'Visa started on', required: true },
      ],
    },
    lifespans: [
      {
        id: 'passport',
        label: 'Passport',
        startField: 'issued',
        base: { type: 'duration', amount: 10, unit: 'year' },
        stages: [
          { id: 'valid', label: 'Valid', tone: 'fresh' },
          { id: 'ending', label: 'Ending', tone: 'soon', enterAtDays: 90 },
          { id: 'ended', label: 'Ended', tone: 'dead' },
        ],
      },
      {
        id: 'visa',
        label: 'Visa',
        startField: 'visa',
        base: { type: 'duration', amount: 6, unit: 'month' },
        stages: [
          { id: 'valid', label: 'Valid', tone: 'fresh' },
          { id: 'ended', label: 'Ended', tone: 'dead' },
        ],
      },
    ],
    theme: { wordmark: 'Passport wordmark' },
    copy: { addLabel: 'Add a passport' },
  });
  if (!r.ok) throw new Error(`test spec invalid: ${JSON.stringify(r.error)}`);
  return r.value;
})();

const specIdOf = (node: Element | null) => (node as unknown as { spec: { id: string } }).spec.id;

describe('template app: a passed spec', () => {
  it('shows its name, its lifespan labels and its wordmark, not bone.json', async () => {
    app = await mountApp(document.body, deps(new IDBFactory(), { spec: passportSpec }));
    await waitFor(() => shadow(list(), 'oss-empty'));
    expect(shadow(document.querySelector('oss-shell'), '.wordmark')?.textContent).toBe('Passport wordmark');
    expect(document.querySelector('h1')?.textContent).toBe('Passport desk');
    expect(document.querySelector('.bone-hero p')?.textContent).toBe('Add your first item to watch its passport and visa count down.');
    expect(document.documentElement.textContent).not.toContain('Bone Template');
  });

  it('prefills today on every lifespan start day and adds an item that is listed, with its add label', async () => {
    app = await mountApp(document.body, deps(new IDBFactory(), { spec: passportSpec }));
    const empty = await waitFor(() => shadow(list(), 'oss-empty'));
    (shadow(empty, 'oss-button[variant="primary"]') as HTMLElement).click();
    expect(sheetFields().map((f) => [f.field?.key, f.value])).toEqual([
      ['holder', undefined],
      ['issued', '2026-11-18'],
      ['visa', '2026-11-18'],
    ]);
    type(sheetFields()[0], 'Ada');
    (shadow(sheet(), '.foot oss-button') as HTMLElement).click();
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(list()?.entries.map((e) => e.values)).toEqual([{ holder: 'Ada', issued: '2026-11-18', visa: '2026-11-18' }]);
    expect(toastText()).toBe('Added Ada');
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Add a passport']);
    await openItem('Ada');
    expect(detail()?.querySelectorAll('oss-lifespan')).toHaveLength(2);
  });

  it('keeps two mounts with different specs apart', async () => {
    const a = document.createElement('div');
    const b = document.createElement('div');
    document.body.append(a, b);
    const first = await mountApp(a, deps(new IDBFactory()));
    const second = await mountApp(b, deps(new IDBFactory(), { spec: passportSpec }));
    try {
      expect(a.querySelector('h1')?.textContent).toBe('Bone Template');
      expect(b.querySelector('h1')?.textContent).toBe('Passport desk');
      expect(a.querySelector('.bone-hero p')?.textContent).toContain('window');
      expect(b.querySelector('.bone-hero p')?.textContent).toContain('passport and visa');
      expect(specIdOf(a.querySelector('oss-list'))).toBe('bone-template');
      expect(specIdOf(b.querySelector('oss-list'))).toBe('passport-test');
    } finally {
      first.close();
      second.close();
    }
  });

  it('still uses bone.json when no spec is passed', async () => {
    app = await mountApp(document.body, deps(new IDBFactory()));
    await waitFor(() => shadow(list(), 'oss-empty'));
    expect(document.querySelector('h1')?.textContent).toBe(boneSpec.name);
    expect(specIdOf(list())).toBe(boneSpec.id);
  });
});
