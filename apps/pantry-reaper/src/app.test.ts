// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { openStore } from '@ossuary/core/store';
import type { AlertEnv, OssField } from '@ossuary/core/ui';
import { IDBFactory } from 'fake-indexeddb';
import ICAL from 'ical.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type App, type AppDeps, mountApp } from './app';
import { samples } from './data/samples';
import { foods } from './data/foods';
import { searchFoods } from './data/search';
import { boneSpec } from './spec';

const yogurt = foods.find((f) => f.name === 'Yogurt');
if (!yogurt) throw new Error('Yogurt is missing from foods.json');

let app: App | undefined;
afterEach(() => {
  app?.close();
  app = undefined;
  document.body.replaceChildren();
});

function deps(indexedDB: IDBFactory = new IDBFactory()): AppDeps {
  let ids = 0;
  return {
    indexedDB,
    clock: () => new Date(2026, 10, 17, 9, 30),
    newId: () => `id-${++ids}`,
    download: vi.fn(),
  };
}

const shadow = (el: Element | null | undefined, sel: string) => el?.shadowRoot?.querySelector(sel) ?? null;
const list = () => document.querySelector('oss-list');
const press = (target: Element, key: string) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));

/** Opens the detail view of the first listed item. */
async function openFirstItem(): Promise<void> {
  const item = await vi.waitFor(() => {
    const el = shadow(list(), 'oss-item');
    if (!el) throw new Error('no item yet');
    return el;
  });
  (shadow(item, 'a') as HTMLElement).click();
  await vi.waitFor(() => expect(document.querySelector('.pr-detail:not([hidden])')).not.toBeNull());
}

async function seeded(values: Record<string, string>): Promise<IDBFactory> {
  const indexedDB = new IDBFactory();
  const opened = await openStore(boneSpec, { newId: () => 'seed-1', nowIso: () => '2026-11-17T08:00:00.000Z', indexedDB });
  if (!opened.ok) throw new Error('store did not open');
  await opened.value.create(values);
  opened.value.close();
  return indexedDB;
}

describe('pantry reaper app', () => {
  it('renders the themed shell and the empty state', async () => {
    app = await mountApp(document.body, deps());
    const shell = document.querySelector('oss-shell');
    expect(shell?.style.getPropertyValue('--light-accent')).toBe('#b8460e');
    expect(shell?.style.getPropertyValue('--crypt-accent')).toBe('#f07639');
    expect(shadow(shell, '.wordmark')?.textContent).toBe('Pantry Reaper');
    const empty = shadow(list(), 'oss-empty');
    expect(empty?.getAttribute('kind')).toBe('empty');
    expect(shadow(empty, 'h2')?.textContent).toBe("Nothing's dying yet.");
    expect(document.querySelector('h1')?.textContent).toBeTruthy();
  });

  it('shows a stored item with its countdown and stage pill', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'Yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' })));
    const item = await vi.waitFor(() => {
      const el = shadow(list(), 'oss-item');
      if (!el) throw new Error('no item yet');
      return el;
    });
    expect(shadow(item, '.value')?.textContent).toBe('7');
    expect(shadow(item, '.unit')?.textContent).toBe('days');
    expect(shadow(item, 'oss-pill')?.getAttribute('label')).toBe('Keeping well');
    expect(shadow(item, '.title')?.textContent).toBe('Yogurt');
    expect(document.querySelector('h1')?.textContent).toBe('1 thing dies this week');
  });

  it('offers to remove an item whose food is no longer in the snapshot', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'Old jam', food_id: 'gone', storage: 'pantry', bought: '2026-11-01' })));
    const note = await vi.waitFor(() => {
      const n = document.querySelector('.pr-note');
      if (!n) throw new Error('no note yet');
      return n;
    });
    expect(note.textContent).toContain('Old jam');
    (note.querySelector('oss-button') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.pr-note')).toBeNull());
    expect(shadow(list(), 'oss-empty')).not.toBeNull();
  });

  it('Add food opens the add sheet with the search inside it, and a pick fills in the item', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'Yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' })));
    await vi.waitFor(() => expect(shadow(list(), 'oss-item')).not.toBeNull());
    const add = Array.from(document.querySelectorAll('oss-button[slot="primary"]')).find((b) => b.textContent === 'Add food') as HTMLElement;
    add.click();

    const adder = document.querySelector('pr-add-food');
    const dialog = shadow(adder, 'dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(shadow(adder, 'h2')?.textContent).toBe('Add food');
    const search = dialog.querySelector('pr-food-search');
    const input = shadow(search, 'input') as HTMLInputElement;
    expect(search?.shadowRoot?.activeElement).toBe(input);
    // Before a word is typed, the sheet offers common foods, so the first tap can already add something.
    const common = Array.from(search?.shadowRoot?.querySelectorAll('[role="option"] .name') ?? []).map((n) => n.textContent);
    expect(common.length).toBeGreaterThanOrEqual(4);
    expect(common).toContain('Eggs');

    input.value = 'spinach';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    press(input, 'Enter');
    expect(dialog.open).toBe(false);
    const sheet = document.querySelector('oss-sheet');
    const fields = Array.from(sheet?.shadowRoot?.querySelectorAll('oss-field') ?? []) as OssField[];
    expect(fields[0]?.value).toBe(searchFoods(foods, 'spinach')[0]?.name);
    expect((shadow(sheet, 'dialog') as HTMLDialogElement).open).toBe(true);
  });

  it('imports a minimal name,date CSV, matching each food and counting the preview with its own shelf life', async () => {
    app = await mountApp(document.body, deps());
    document.querySelector('oss-shell')?.dispatchEvent(new CustomEvent('oss-import-open', { bubbles: true }));
    const importer = document.querySelector('oss-import');
    const area = shadow(importer, 'textarea') as HTMLTextAreaElement;
    area.value = 'item,date\nYogurt,2026-11-15\nBananas,2026-11-16\nUnicorn steak,2026-11-16\n';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    expect(Array.from(importer?.shadowRoot?.querySelectorAll('.map select') ?? []).map((s) => (s as HTMLSelectElement).value)).toEqual(['name', 'bought']);
    expect(shadow(importer, '.summary')?.textContent).toBe('2 items ready, 1 skipped');
    expect(shadow(importer, '.skipped .reason')?.textContent).toBe('No USDA FoodKeeper food matches “Unicorn steak”');
    // Yogurt bought on the 15th keeps 7 days in the fridge: the preview uses the food's own FoodKeeper days.
    const first = shadow(importer, '.preview oss-item') as HTMLElement & { evaluation?: { lifespans: { expiresAt: string }[] } };
    expect(first.evaluation?.lifespans[0]?.expiresAt).toBe('2026-11-22');

    (shadow(importer, '.foot oss-button[variant="primary"]') as HTMLElement).click();
    await vi.waitFor(() => expect(list()?.entries).toHaveLength(2));
    expect(list()?.entries.map((e) => [e.values.name, e.values.storage, e.evaluation.lifespans[0]?.expiresAt])).toEqual([
      ['Yogurt', 'fridge', '2026-11-22'],
      ['Bananas', 'fridge', '2026-11-19'],
    ]);
  });

  it('the empty state button opens the same add sheet', async () => {
    app = await mountApp(document.body, deps());
    shadow(list(), 'oss-empty')?.dispatchEvent(new CustomEvent('oss-add', { bubbles: true, composed: true }));
    expect((shadow(document.querySelector('pr-add-food'), 'dialog') as HTMLDialogElement).open).toBe(true);
  });

  it('finds a food with the keyboard, opens the sheet prefilled and saves the item', async () => {
    app = await mountApp(document.body, deps());
    const search = document.querySelector('pr-food-search');
    const input = shadow(search, 'input') as HTMLInputElement;
    input.value = 'yogurt';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    const options = Array.from(search?.shadowRoot?.querySelectorAll('[role="option"]') ?? []);
    const expected = searchFoods(foods, 'yogurt');
    expect(options.map((o) => o.querySelector('.name')?.textContent)).toEqual(expected.map((f) => f.name.split(', ')[0]));
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(options[0]?.textContent).toContain('Fridge 7 days · Freezer 1 month');

    press(input, 'ArrowDown');
    press(input, 'ArrowDown');
    press(input, 'ArrowUp');
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0]?.id);
    expect(options[0]?.getAttribute('aria-selected')).toBe('true');
    press(input, 'Enter');
    expect(input.getAttribute('aria-expanded')).toBe('false');

    const sheet = document.querySelector('oss-sheet');
    const fields = Array.from(sheet?.shadowRoot?.querySelectorAll('oss-field') ?? []) as OssField[];
    expect(fields.map((f) => [f.field?.key, f.value])).toEqual([
      ['name', 'Yogurt'],
      ['storage', 'fridge'],
      ['bought', '2026-11-17'],
    ]);
    expect(sheet?.shadowRoot?.textContent).not.toContain('FoodKeeper entry');
    (shadow(sheet, '.foot oss-button') as HTMLElement).click();

    await vi.waitFor(() => expect(shadow(list(), 'oss-item')).not.toBeNull());
    expect(list()?.entries.map((e) => e.values)).toEqual([{ name: 'Yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' }]);
  });

  it('keeps the food when a saved item is edited', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'Yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' })));
    await openFirstItem();
    (document.querySelector('[data-action="edit"]') as HTMLElement).click();
    const sheet = document.querySelector('oss-sheet');
    const fields = Array.from(sheet?.shadowRoot?.querySelectorAll('oss-field') ?? []) as OssField[];
    expect(fields.map((f) => f.field?.key)).toEqual(['name', 'storage', 'bought']);
    const name = shadow(fields[0], 'input') as HTMLInputElement;
    name.value = 'Greek yogurt';
    name.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    (shadow(sheet, '.foot oss-button') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.pr-detail h1')?.textContent).toBe('Greek yogurt'));
    expect(list()?.entries[0]?.values).toEqual({ name: 'Greek yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' });
  });

  it('moves an item to the freezer with a date-jump toast, a trace line and Undo', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'Yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' })));
    await openFirstItem();
    const expires = () => document.querySelector('.pr-detail time')?.getAttribute('datetime');
    expect(expires()).toBe('2026-11-24');
    const radios = Array.from(document.querySelector('pr-storage-switch')?.shadowRoot?.querySelectorAll('[role="radio"]') ?? []);
    expect(radios.map((r) => r.textContent)).toEqual(['Fridge', 'Freezer']);
    (radios[1] as HTMLElement).click();

    await vi.waitFor(() => expect(expires()).toBe('2026-12-17'));
    const toast = document.querySelector('oss-toast');
    expect(shadow(toast, '.toast span')?.textContent).toBe('Moved to freezer: +23 days');
    // One baseline: the trace starts from the freezer's own 30 days, and the toast's +23 is 30 minus the fridge's 7.
    const baseLine = () => document.querySelector('oss-trace')?.shadowRoot?.querySelector('li')?.textContent;
    expect(baseLine()).toBe('Base: Storage is Freezer (USDA FoodKeeper)30 days');
    expect(list()?.entries[0]?.values.storage).toBe('freezer');

    (shadow(toast, '.toast button') as HTMLElement).click();
    await vi.waitFor(() => expect(expires()).toBe('2026-11-24'));
    expect(list()?.entries[0]?.values).toEqual({ name: 'Yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' });
    expect(baseLine()).toBe('Base: Storage is Fridge (USDA FoodKeeper)7 days');
  });

  it('exports the selected item as a calendar file with the alarms still ahead', async () => {
    const d = deps(await seeded({ name: 'Yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' }));
    app = await mountApp(document.body, d);
    await openFirstItem();
    (document.querySelector('[data-action="calendar"]') as HTMLElement).click();

    expect(d.download).toHaveBeenCalledTimes(1);
    const [filename, text, mime] = vi.mocked(d.download as NonNullable<AppDeps['download']>).mock.calls[0] ?? [];
    expect([filename, mime]).toEqual(['pantry-reaper.ics', 'text/calendar']);
    const events = new ICAL.Component(ICAL.parse(String(text))).getAllSubcomponents('vevent');
    expect(events).toHaveLength(1);
    const event = events[0] as ICAL.Component;
    expect(String(event.getFirstPropertyValue('summary'))).toBe('Yogurt');
    expect(String(event.getFirstPropertyValue('dtstart'))).toBe('2026-11-24');
    // Expires in 7 days, so the 14-day alarm is already past; the 3-day and same-day ones remain.
    const triggers = event.getAllSubcomponents('valarm').map((a) => String(a.getFirstPropertyValue('trigger')));
    expect(triggers).toEqual(['-P2DT15H', 'PT9H']);
    expect(shadow(document.querySelector('oss-toast'), '.toast span')?.textContent).toBe('Calendar file saved');
  });

  it('shows a store error as one line and one action, without throwing', async () => {
    const broken = { open: () => { throw new Error('blocked by the browser'); } } as unknown as IDBFactory;
    app = await mountApp(document.body, deps(broken));
    const empty = shadow(list(), 'oss-empty');
    expect(empty?.getAttribute('kind')).toBe('error');
    expect(empty?.shadowRoot?.textContent).toContain('Storage is not available');
    expect(empty?.shadowRoot?.querySelectorAll('oss-button')).toHaveLength(1);
  });
});

/** Every live region in `root` and its open shadow roots, with the tag of the element that hosts it. */
function liveRegions(root: Document | ShadowRoot): { host: string; el: Element }[] {
  const found: { host: string; el: Element }[] = [];
  root.querySelectorAll('*').forEach((e) => {
    if (e.matches('[aria-live], [role="status"], [role="alert"]')) found.push({ host: ((e.getRootNode() as ShadowRoot).host?.tagName ?? 'document').toLowerCase(), el: e });
    if (e.shadowRoot) found.push(...liveRegions(e.shadowRoot));
  });
  return found;
}

describe('pantry reaper accessibility', () => {
  const stored = { name: 'Yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' };

  it('names the detail countdown as one sentence: food, stage, when, with the digits hidden', async () => {
    app = await mountApp(document.body, deps(await seeded(stored)));
    await openFirstItem();
    const count = document.querySelector('.pr-detail .pr-count');
    expect(count?.getAttribute('aria-label')).toBe('Yogurt. Keeping well. Expires in 7 days, Tuesday 24 November.');
    expect(count?.querySelector('.pr-num')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps live regions to the toast and the search count, polite, none around a countdown', async () => {
    app = await mountApp(document.body, deps(await seeded(stored)));
    await openFirstItem();
    (document.querySelector('oss-toast') as unknown as { show(m: string): void }).show('Moved to freezer: +58 days');
    const regions = liveRegions(document);
    expect(new Set(regions.map((r) => r.host))).toEqual(new Set(['oss-toast', 'pr-food-search']));
    for (const { host, el } of regions) {
      expect(el.getAttribute('role'), host).toBe('status');
      expect(el.getAttribute('aria-live'), host).toBe('polite');
      expect(el.querySelector('time, .count, .value, .pr-count'), host).toBeNull();
    }
  });

  it('paints the page itself with the Pantry Reaper canvas, in the crypt and in light', async () => {
    app = await mountApp(document.body, deps());
    expect(document.documentElement.style.getPropertyValue('--light-canvas')).toBe('#f2efea');
    expect(document.documentElement.style.getPropertyValue('--crypt-canvas')).toBe('#14120d');
    expect(document.documentElement.hasAttribute('data-themed')).toBe(true);
    expect(document.documentElement.dataset.motif).toBe('candle');
  });
});

describe('first visit', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };
  const listed = () => Array.from(list()?.shadowRoot?.querySelectorAll('oss-item') ?? []);

  it('opens on the sample items once, says so, and Clear takes them away', async () => {
    const indexedDB = new IDBFactory();
    const storage = memory();
    app = await mountApp(document.body, { ...deps(indexedDB), samples, storage });
    await vi.waitFor(() => expect(listed().length).toBeGreaterThan(0));
    expect(listed().some((i) => i.shadowRoot?.textContent?.includes('Chicken thighs'))).toBe(true);
    // Named in the page flow above the list, not in a toast over the cards.
    const note = document.querySelector('oss-note');
    expect(note?.getAttribute('text')).toContain('sample items');
    expect(shadow(document.querySelector('oss-toast'), '.toast')).toBeNull();
    (shadow(note, 'button') as HTMLElement).click();
    await vi.waitFor(() => expect(listed()).toHaveLength(0));
    expect(document.querySelector('oss-note')).toBeNull();
    app.close();
    document.body.replaceChildren();
    app = await mountApp(document.body, { ...deps(indexedDB), samples, storage });
    await vi.waitFor(() => expect(list()?.shadowRoot?.querySelector('oss-empty')).not.toBeNull());
    expect(listed()).toHaveLength(0);
  });

  it('adds nothing without samples', async () => {
    app = await mountApp(document.body, { ...deps(), storage: memory() });
    await vi.waitFor(() => expect(list()?.shadowRoot?.querySelector('oss-empty')).not.toBeNull());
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

/** Remembers the alerts choice in memory, as localStorage would. */
function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const kept = new Map<string, string>();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
}

const alertsControl = () => document.querySelector('oss-alerts');
const alertsWord = () => shadow(alertsControl(), '.word')?.textContent;
const pressAlerts = () => (shadow(alertsControl(), 'button') as HTMLElement).click();
const toastText = () => shadow(document.querySelector('oss-toast'), '.toast span')?.textContent;
const alertDeps = (indexedDB: IDBFactory, extra: Partial<AppDeps>): AppDeps => ({ ...deps(indexedDB), ...extra });

describe('pantry reaper app: stage alerts', () => {
  const bought = { name: 'Yogurt', food_id: yogurt.id, storage: 'fridge', bought: '2026-11-17' };

  it('puts the warnings control in the top bar and asks for nothing on load', async () => {
    const n = notifications();
    app = await mountApp(document.body, alertDeps(await seeded(bought), { alerts: n.env, storage: memoryStorage() }));
    await vi.waitFor(() => expect(shadow(list(), 'oss-item')).not.toBeNull());
    expect(alertsControl()?.getAttribute('slot')).toBe('actions');
    expect(alertsControl()?.parentElement).toBe(document.querySelector('oss-shell'));
    expect(alertsWord()).toBe('Warn me');
    expect(n.seen.asked).toBe(0);
    expect(n.seen.shown).toEqual([]);
  });

  it('turns on with a press, asks once, and says so in the toast', async () => {
    const n = notifications();
    app = await mountApp(document.body, alertDeps(await seeded(bought), { alerts: n.env, storage: memoryStorage() }));
    await vi.waitFor(() => expect(shadow(list(), 'oss-item')).not.toBeNull());
    pressAlerts();
    await vi.waitFor(() => expect(toastText()).toBe('Warnings on'));
    expect(n.seen.asked).toBe(1);
    expect(alertsWord()).toBe('Warnings on');
    expect(shadow(alertsControl(), '.card')?.textContent).toContain('use Add to calendar');
  });

  it('says so when the browser has no notifications, and blocked when permission was denied', async () => {
    app = await mountApp(document.body, alertDeps(await seeded(bought), { alerts: { Notification: undefined }, storage: memoryStorage() }));
    await vi.waitFor(() => expect(shadow(list(), 'oss-item')).not.toBeNull());
    expect(alertsWord()).toBe('Warnings unavailable');
    pressAlerts();
    expect(toastText()).toBeUndefined();
    app.close();
    document.body.replaceChildren();

    const denied = notifications('denied');
    app = await mountApp(document.body, alertDeps(await seeded(bought), { alerts: denied.env, storage: memoryStorage() }));
    await vi.waitFor(() => expect(shadow(list(), 'oss-item')).not.toBeNull());
    expect(alertsWord()).toBe('Warnings blocked');
    expect(shadow(alertsControl(), '.state')?.textContent).toBe('Blocked in browser settings.');
    pressAlerts();
    expect(denied.seen.asked).toBe(0);
  });

  it("on the next open announces what crossed, counted with the food's own shelf life", async () => {
    // A food whose fridge life is not the 7 days of bone.json, so the wrong spec would give another day and another stage.
    const long = foods.find((f) => (f.days.fridge ?? 0) >= 20 && (f.days.fridge ?? 0) <= 60);
    if (!long?.days.fridge) throw new Error('foods.json has no food with 20 to 60 days in the fridge');
    const item = { name: long.name, food_id: long.id, storage: 'fridge', bought: '2026-11-17' };
    const indexedDB = await seeded(item);
    const storage = memoryStorage();
    const n = notifications();

    app = await mountApp(document.body, alertDeps(indexedDB, { alerts: n.env, storage }));
    await vi.waitFor(() => expect(shadow(list(), 'oss-item')).not.toBeNull());
    pressAlerts();
    await vi.waitFor(() => expect(alertsWord()).toBe('Warnings on'));
    expect(n.seen.shown).toMatchObject([{ title: long.name, options: { tag: 'pantry-reaper:opt-in' } }]); // the opt-in notification
    n.seen.shown.length = 0;
    app.close();
    expect(n.seen.timers.size).toBe(0);
    document.body.replaceChildren();

    // Three days before the food's own end: Use soon. The date rolls over months as a local Date does.
    const reopened = () => new Date(2026, 10, 17 + long.days.fridge! - 3, 9, 30);
    app = await mountApp(document.body, { ...alertDeps(indexedDB, { alerts: n.env, storage }), clock: reopened });
    await vi.waitFor(() => expect(n.seen.shown).toHaveLength(1));
    expect(n.seen.shown[0]).toMatchObject({
      title: long.name,
      options: { body: 'Use soon. Best by ends in 3 days.', tag: 'pantry-reaper:seed-1:best_by' },
    });
  });
});
