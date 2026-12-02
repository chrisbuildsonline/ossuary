// @vitest-environment happy-dom
// Runs against the placeholder bone.json. Not copied into generated apps.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openStore } from '@ossuary/core/store';
import { parseBoneSpec } from '@ossuary/core/schema';
import type { AlertEnv, OssField } from '@ossuary/core/ui';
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
    // Opened again (a later visit, or the same app in its own tab): the samples are still there, so the note is too.
    expect(note()?.getAttribute('action')).toBe('Clear samples');
    expect(note()?.nextElementSibling).toBe(list());
  });

  it('shows the note on a later visit until the samples are cleared, and then never again', async () => {
    const indexedDB = new IDBFactory();
    const storage = memory();
    app = await mountApp(document.body, deps(indexedDB, { samples: twoSamples, storage }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 2 || null);
    app.close();
    document.body.replaceChildren();

    app = await mountApp(document.body, deps(indexedDB, { samples: twoSamples, storage }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 2 || null);
    note()?.dispatchEvent(new CustomEvent('oss-action'));
    await waitFor(() => shadow(list(), 'oss-empty'));
    expect(note()).toBeNull();
    app.close();
    document.body.replaceChildren();

    app = await mountApp(document.body, deps(indexedDB, { samples: twoSamples, storage }));
    await waitFor(() => shadow(list(), 'oss-empty'));
    expect(note()).toBeNull();
  });

  it('drops the note on a later visit once the last sample was removed, and never shows it for the visitor\'s own items', async () => {
    const indexedDB = new IDBFactory();
    const storage = memory();
    app = await mountApp(document.body, deps(indexedDB, { samples: () => [sample], storage }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 1 || null);
    app.close();
    document.body.replaceChildren();

    // The only sample is deleted from the store behind the app's back; a new item takes its place.
    const opened = await openStore(boneSpec, { newId: () => 'mine', nowIso: () => '2026-11-18T08:00:00.000Z', indexedDB });
    if (!opened.ok) throw new Error('store did not open');
    const all = await opened.value.list();
    if (!all.ok) throw new Error('list failed');
    for (const item of all.value) await opened.value.remove(item.id);
    await opened.value.create({ name: 'Mine', started: '2026-11-10' });
    opened.value.close();

    app = await mountApp(document.body, deps(indexedDB, { samples: () => [sample], storage }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 1 || null);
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

  it('is the same file, byte for byte, as Library Lich\'s app.ts, which keeps it as scaffolded', () => {
    // Vitest runs from the repo root; under happy-dom import.meta.url is not a file URL.
    const template = readFileSync(join(process.cwd(), 'tools/bone-forge/template/src/app.ts'), 'utf8');
    const lich = readFileSync(join(process.cwd(), 'apps/library-lich/src/app.ts'), 'utf8');
    expect(lich === template).toBe(true);
  });

  it('gives Library Lich, which runs this same app.ts, the "Returned" label from its own bone.json', async () => {
    const lich = parseBoneSpec(JSON.parse(readFileSync(join(process.cwd(), 'apps/library-lich/bone.json'), 'utf8')));
    if (!lich.ok) throw new Error(JSON.stringify(lich.error));
    expect(lich.value.copy?.doneLabel).toBe('Returned');
    const title = lich.value.entity.titleField;
    const start = lich.value.lifespans[0]?.startField ?? '';
    const indexedDB = new IDBFactory();
    const opened = await openStore(lich.value, { newId: () => 'b1', nowIso: () => '2026-11-18T08:00:00.000Z', indexedDB });
    if (!opened.ok) throw new Error('store did not open');
    const created = await opened.value.create({ [title]: 'Dracula', [start]: '2026-11-10' });
    if (!created.ok) throw new Error(JSON.stringify(created.error));
    opened.value.close();
    app = await mountApp(document.body, deps(indexedDB, { spec: lich.value }));
    await openItem('Dracula');
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Returned']);
  });

  it('labels the primary action with copy.doneLabel from the spec, and keeps "Done" when the spec has none', async () => {
    expect(boneSpec.copy?.doneLabel).toBeUndefined();
    const parsed = parseBoneSpec({ ...boneSpec, copy: { ...boneSpec.copy, doneLabel: 'Finished with it' } });
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.error));
    app = await mountApp(document.body, deps(await seeded(sample), { spec: parsed.value }));
    await openItem('Blue box');
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Finished with it']);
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

/** A fake Notification API and timers for the alerts control. Nothing here is the real browser. */
function notifications(permission: NotificationPermission = 'default', answer: NotificationPermission = 'granted') {
  const seen = { asked: 0, shown: [] as { title: string; options?: NotificationOptions }[], timers: new Map<number, () => void>() };
  class FakeNotification {
    static permission: NotificationPermission = permission;
    static async requestPermission(): Promise<NotificationPermission> {
      seen.asked += 1;
      FakeNotification.permission = answer;
      return answer;
    }
    constructor(title: string, options?: NotificationOptions) {
      seen.shown.push({ title, options });
    }
  }
  let handle = 0;
  const env: Partial<AlertEnv> = {
    Notification: FakeNotification,
    serviceWorker: undefined,
    setTimer: (fn) => {
      seen.timers.set(++handle, fn);
      return handle;
    },
    clearTimer: (h) => void seen.timers.delete(h as number),
  };
  return { env, seen };
}

const alertsControl = () => document.querySelector('oss-alerts');
const alertsWord = () => shadow(alertsControl(), '.word')?.textContent;
const pressAlerts = () => (shadow(alertsControl(), 'button') as HTMLElement).click();
const lateOne: Values = { name: 'Late one', started: '2026-10-22' }; // a 30 day window: ends 2026-11-21

describe('template app: stage alerts', () => {
  it('puts the warnings control in the top bar and asks for nothing on load', async () => {
    const n = notifications();
    app = await mountApp(document.body, deps(await seeded(lateOne), { alerts: n.env, storage: memory() }));
    await waitFor(() => shadow(list(), 'oss-item'));
    const control = alertsControl();
    expect(control?.getAttribute('slot')).toBe('actions');
    expect(control?.parentElement).toBe(document.querySelector('oss-shell'));
    expect(alertsWord()).toBe('Warn me');
    expect(n.seen.asked).toBe(0);
    expect(n.seen.shown).toEqual([]);
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Add item']);
  });

  it('turns on with a press: asks once, and the toast and the control say so', async () => {
    const n = notifications();
    app = await mountApp(document.body, deps(await seeded(lateOne), { alerts: n.env, storage: memory() }));
    await waitFor(() => shadow(list(), 'oss-item'));
    pressAlerts();
    await vi.waitFor(() => expect(toastText()).toBe('Warnings on'));
    expect(n.seen.asked).toBe(1);
    expect(alertsWord()).toBe('Warnings on');
    pressAlerts();
    await vi.waitFor(() => expect(toastText()).toBe('Warnings off'));
    expect(alertsWord()).toBe('Warn me');
    expect(n.seen.asked).toBe(1);
  });

  it('says so when the browser has no notifications, and a press does nothing', async () => {
    app = await mountApp(document.body, deps(await seeded(lateOne), { alerts: { Notification: undefined }, storage: memory() }));
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(alertsWord()).toBe('Warnings unavailable');
    pressAlerts();
    await Promise.resolve();
    expect(toastText()).toBeUndefined();
    expect(shadow(alertsControl(), '.state')?.textContent).toBe('This browser has no notifications.');
  });

  it('says blocked in browser settings when permission was denied', async () => {
    const n = notifications('denied');
    app = await mountApp(document.body, deps(await seeded(lateOne), { alerts: n.env, storage: memory() }));
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(alertsWord()).toBe('Warnings blocked');
    expect(shadow(alertsControl(), '.state')?.textContent).toBe('Blocked in browser settings.');
    pressAlerts();
    expect(n.seen.asked).toBe(0);
  });

  it('shows the honest limits next to the control', async () => {
    app = await mountApp(document.body, deps(await seeded(lateOne), { alerts: notifications().env, storage: memory() }));
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(shadow(alertsControl(), '.card')?.textContent).toContain('When it is closed nothing is sent, and the next open catches up.');
    expect(shadow(alertsControl(), '.card')?.textContent).toContain('use Add to calendar');
  });

  it('on the next open announces what crossed while the app was closed', async () => {
    const indexedDB = await seeded(lateOne);
    const storage = memory();
    const n = notifications();
    app = await mountApp(document.body, deps(indexedDB, { clock: () => new Date(2026, 10, 10, 9, 30), alerts: n.env, storage }));
    await waitFor(() => shadow(list(), 'oss-item'));
    pressAlerts();
    await vi.waitFor(() => expect(alertsWord()).toBe('Warnings on'));
    expect(n.seen.shown).toMatchObject([{ title: 'Late one', options: { tag: 'bone-template:opt-in' } }]); // the opt-in notification only: nothing has crossed since
    n.seen.shown.length = 0;
    app.close();
    expect(n.seen.timers.size).toBe(0);
    document.body.replaceChildren();

    app = await mountApp(document.body, deps(indexedDB, { clock: () => new Date(2026, 10, 19, 9, 30), alerts: n.env, storage }));
    await vi.waitFor(() => expect(n.seen.shown).toHaveLength(1));
    expect(n.seen.shown[0]).toMatchObject({
      title: 'Late one',
      options: { body: 'Last days. Window ends in 2 days.', tag: 'bone-template:seed-1:window' },
    });
    expect(alertsWord()).toBe('Warnings on');
  });

  it('does not announce the same crossing again after the app is opened once more', async () => {
    const indexedDB = await seeded(lateOne);
    const storage = memory();
    const n = notifications();
    app = await mountApp(document.body, deps(indexedDB, { clock: () => new Date(2026, 10, 10, 9, 30), alerts: n.env, storage }));
    await waitFor(() => shadow(list(), 'oss-item'));
    pressAlerts();
    await vi.waitFor(() => expect(alertsWord()).toBe('Warnings on'));
    n.seen.shown.length = 0; // the opt-in notification
    app.close();
    document.body.replaceChildren();
    const later = () => new Date(2026, 10, 19, 9, 30);
    app = await mountApp(document.body, deps(indexedDB, { clock: later, alerts: n.env, storage }));
    await vi.waitFor(() => expect(n.seen.shown).toHaveLength(1));
    app.close();
    document.body.replaceChildren();
    app = await mountApp(document.body, deps(indexedDB, { clock: later, alerts: n.env, storage }));
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(n.seen.shown).toHaveLength(1);
  });

  it('works for a spec that is not bone.json, under its own memory key', async () => {
    const storage = memory();
    const n = notifications('granted');
    app = await mountApp(document.body, deps(new IDBFactory(), { spec: passportSpec, alerts: n.env, storage }));
    await waitFor(() => shadow(list(), 'oss-empty'));
    pressAlerts();
    await vi.waitFor(() => expect(alertsWord()).toBe('Warnings on'));
    expect(storage.getItem('ossuary:passport-test:alerts')).not.toBeNull();
    expect(storage.getItem('ossuary:bone-template:alerts')).toBeNull();
  });
});


describe('template app: the words for the end', () => {
  const first = boneSpec.lifespans[0] as (typeof boneSpec.lifespans)[number];
  const due = { ...boneSpec, lifespans: [{ ...first, endWord: 'Due' }] };

  it('reads "due" in the headline and the line when the spec sets an end word, with no repeated label', async () => {
    app = await mountApp(document.body, deps(await seeded(sample, { name: 'Late one', started: '2026-10-22' }), { spec: due }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 2 || null);
    expect(document.querySelector('h1')?.textContent).toBe('1 due this week');
    expect(document.querySelector('.bone-hero p')?.textContent).toBe('Late one: due in 3 days.');
  });

  it('says "today" and "tomorrow" in the same words', async () => {
    // The window is 30 days: started 2026-10-19 ends today (18 Nov), started 2026-10-22 ends 21 Nov.
    app = await mountApp(document.body, deps(await seeded({ name: 'Dracula', started: '2026-10-19' }, { name: 'Frankenstein', started: '2026-10-22' }), { spec: due }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 2 || null);
    expect(document.querySelector('h1')?.textContent).toBe('2 due this week');
    expect(document.querySelector('.bone-hero p')?.textContent).toBe('Dracula: due today, Frankenstein: due in 3 days.');
  });

  it('says "Nothing due this week" for a quiet week', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'Early', started: '2026-11-17' }), { spec: due }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 1 || null);
    expect(document.querySelector('h1')?.textContent).toBe('Nothing due this week');
  });

  it('keeps the old words without an end word', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'Late one', started: '2026-10-22' })));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 1 || null);
    expect(document.querySelector('h1')?.textContent).toBe('1 ends this week');
    expect(document.querySelector('.bone-hero p')?.textContent).toBe('Late one: Window ends in 3 days.');
  });

  it('leaves out a label that repeats the item name', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'Spare window', started: '2026-10-22' })));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 1 || null);
    expect(document.querySelector('.bone-hero p')?.textContent).toBe('Spare window: ends in 3 days.');
  });
});
