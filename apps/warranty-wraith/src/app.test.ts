// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { openStore } from '@ossuary/core/store';
import { type AlertEnv, type OssBanner, type OssField, type OssLifespan, type OssTrace, deepActiveElement } from '@ossuary/core/ui';
import { IDBFactory } from 'fake-indexeddb';
import ICAL from 'ical.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type App, type AppDeps, mountApp } from './app';
import { samples } from './data/samples';
import type { Recall } from './data/cpsc';
import { boneSpec, defaults } from './spec';

let app: App | undefined;
afterEach(() => {
  app?.close();
  app = undefined;
  document.body.replaceChildren();
  history.replaceState(null, '', location.pathname);
});

// Tue 17 Nov 2026, 09:30 local time.
const clock = () => new Date(2026, 10, 17, 9, 30);

function deps(indexedDB: IDBFactory = new IDBFactory(), extra: Partial<AppDeps> = {}): AppDeps {
  let ids = 0;
  return { indexedDB, clock, newId: () => `id-${++ids}`, download: vi.fn(), ...extra };
}

type Values = Record<string, string | number>;

async function seeded(...items: Values[]): Promise<IDBFactory> {
  const indexedDB = new IDBFactory();
  let n = 0;
  const opened = await openStore(boneSpec, { newId: () => `seed-${++n}`, nowIso: () => '2026-11-17T08:00:00.000Z', indexedDB });
  if (!opened.ok) throw new Error('store did not open');
  for (const values of items) {
    const r = await opened.value.create(values);
    if (!r.ok) throw new Error(`seed failed: ${JSON.stringify(r.error)}`);
  }
  opened.value.close();
  return indexedDB;
}

const kettle: Values = { name: 'Acme kettle', retailer: 'Corner Shop', bought: '2026-10-08' };

const shadow = (el: Element | null | undefined, sel: string) => el?.shadowRoot?.querySelector(sel) ?? null;
const shadowAll = (el: Element | null | undefined, sel: string) => Array.from(el?.shadowRoot?.querySelectorAll(sel) ?? []);
const list = () => document.querySelector('oss-list');
const sheet = () => document.querySelector('oss-sheet');
const toastText = () => shadow(document.querySelector('oss-toast'), '.toast span')?.textContent;
const toastUndo = () => shadow(document.querySelector('oss-toast'), '.toast button') as HTMLElement | null;
const primaryPill = () =>
  Array.from(document.querySelectorAll('oss-shell > oss-button[slot="primary"]')).filter((b) => !(b as HTMLElement).hidden) as HTMLElement[];
const sheetFields = () => shadowAll(sheet(), 'oss-field') as OssField[];
/** The foot controls of the open text sheet (the claim sheet), in order. */
const sheetActions = () => shadowAll(sheet(), '.foot > *') as HTMLElement[];
const action = (label: string) => {
  const found = sheetActions().find((a) => a.textContent?.trim() === label);
  if (!found) throw new Error(`no sheet action ${label}`);
  return found;
};

/** Puts a fake clipboard on navigator (or takes it away with `undefined`); restored after each test. */
const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
function clipboard(value: Partial<Clipboard> | undefined): void {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}
afterEach(() => {
  if (realClipboard) Object.defineProperty(navigator, 'clipboard', realClipboard);
  else delete (navigator as { clipboard?: unknown }).clipboard;
});

async function waitFor<T>(find: () => T | null | undefined, what = 'element'): Promise<T> {
  return vi.waitFor(() => {
    const v = find();
    if (v === null || v === undefined) throw new Error(`no ${what} yet`);
    return v;
  });
}

/** Opens the detail view of the listed item with `name`. */
async function openItem(name: string): Promise<void> {
  const item = await waitFor(() => shadowAll(list(), 'oss-item').find((i) => shadow(i, '.title')?.textContent === name), name);
  (shadow(item, 'a') as HTMLElement).click();
  await vi.waitFor(() => expect(document.querySelector('.ww-detail:not([hidden]) h1')?.textContent).toBe(name));
}

function type(field: OssField | undefined, value: string): void {
  const input = shadow(field, 'input') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

describe('warranty wraith app: home, add, edit and done', () => {
  it('shows the themed shell and the empty state with the ghost parcel and the spec title', async () => {
    app = await mountApp(document.body, deps());
    const shell = document.querySelector('oss-shell');
    expect(shell?.style.getPropertyValue('--light-accent')).toBe('#5a4bd1');
    expect(shell?.style.getPropertyValue('--crypt-accent')).toBe('#9086e0');
    // The page behind the shell is the cool canvas too, not the core default.
    expect(document.documentElement.style.getPropertyValue('--light-canvas')).toBe('#edeff6');
    expect(document.documentElement.style.getPropertyValue('--crypt-canvas')).toBe('#0b0e16');
    expect(shadow(shell, '.wordmark')?.textContent).toBe('Warranty Wraith');
    const empty = await waitFor(() => shadow(list(), 'oss-empty'));
    expect(empty.getAttribute('kind')).toBe('empty');
    expect(shadow(empty, 'h2')?.textContent).toBe(boneSpec.copy?.emptyTitle);
    expect(shadow(empty, '.art svg')?.getAttribute('data-art')).toBe('ghost-parcel');
    expect(document.querySelector('h1')?.textContent).toBeTruthy();
    // One primary action on the screen: the empty state's own.
    expect(primaryPill()).toHaveLength(0);
  });

  it('adds a purchase through the sheet with the spec defaults and a two-countdown preview', async () => {
    app = await mountApp(document.body, deps());
    const empty = await waitFor(() => shadow(list(), 'oss-empty'));
    (shadow(empty, 'oss-button[variant="primary"]') as HTMLElement).click();

    expect(sheetFields().map((f) => [f.field?.key, f.value])).toEqual([
      ['name', undefined],
      ['retailer', undefined],
      ['bought', '2026-11-17'],
      ['return_days', defaults.returnDays],
      ['warranty_months', defaults.warrantyMonths],
      ['price', undefined],
      ['model', undefined],
    ]);
    expect([defaults.returnDays, defaults.warrantyMonths]).toEqual([30, 12]);
    expect(sheet()?.shadowRoot?.textContent).not.toContain('Required.');

    const [name, retailer] = sheetFields();
    type(name, 'Acme kettle');
    type(retailer, 'Corner Shop');
    const preview = shadow(sheet(), '.preview');
    expect(preview?.querySelector('.expires')?.textContent).toBe('Return window: expires in 30 days · Thu 17 Dec');
    expect(Array.from(preview?.querySelectorAll('.others li') ?? []).map((l) => l.querySelector('.label')?.textContent)).toEqual(['Warranty']);

    (shadow(sheet(), '.foot oss-button') as HTMLElement).click();
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(list()?.entries.map((e) => e.values)).toEqual([
      { name: 'Acme kettle', retailer: 'Corner Shop', bought: '2026-11-17', return_days: 30, warranty_months: 12 },
    ]);
    expect(toastText()).toBe('Added Acme kettle');
  });

  it('saves a purchase without a shop, and the meta line and claim note leave the shop out', async () => {
    const d = deps();
    app = await mountApp(document.body, d);
    const empty = await waitFor(() => shadow(list(), 'oss-empty'));
    (shadow(empty, 'oss-button[variant="primary"]') as HTMLElement).click();
    type(sheetFields()[0], 'Desk fan');
    (shadow(sheet(), '.foot oss-button') as HTMLElement).click();
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(list()?.entries.map((e) => e.values)).toEqual([{ name: 'Desk fan', bought: '2026-11-17', return_days: 30, warranty_months: 12 }]);
    await openItem('Desk fan');
    expect(document.querySelector('.ww-meta')?.textContent).toBe('bought Tue 17 Nov');
    (document.querySelector('[data-action="claim"]') as HTMLElement).click();
    action('Add to calendar').click();
    const ics = String(vi.mocked(d.download as NonNullable<AppDeps['download']>).mock.calls[0]?.[1]);
    const note = String(new ICAL.Component(ICAL.parse(ics)).getFirstSubcomponent('vevent')?.getFirstPropertyValue('description'));
    expect(note).toContain('for my Desk fan, bought on 17 November 2026.');
  });

  it('opens the add sheet from the shell pill once purchases exist', async () => {
    app = await mountApp(document.body, deps(await seeded(kettle)));
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Add purchase']);
    primaryPill()[0]?.click();
    expect(shadow(sheet(), 'h2')?.textContent).toBe('Add purchase');
    expect(sheetFields().find((f) => f.field?.key === 'return_days')?.value).toBe(30);
  });

  it('has no input for the dismissed recalls, and an edit keeps their stored value', async () => {
    app = await mountApp(document.body, deps(await seeded({ ...kettle, recalls_dismissed: '27054' })));
    await openItem('Acme kettle');
    (document.querySelector('[data-action="edit"]') as HTMLElement).click();
    expect(sheetFields().map((f) => f.field?.key)).not.toContain('recalls_dismissed');
    expect(sheet()?.shadowRoot?.textContent).not.toContain('Dismissed recalls');
    expect(sheet()?.shadowRoot?.textContent).not.toContain('Required.');
    type(sheetFields()[0], 'Acme K2 kettle');
    (shadow(sheet(), '.foot oss-button') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.ww-detail h1')?.textContent).toBe('Acme K2 kettle'));
    expect(list()?.entries[0]?.values).toEqual({ ...kettle, name: 'Acme K2 kettle', recalls_dismissed: '27054' });
  });

  it('lists a purchase with a lapsed return window and a live warranty as live, and counts the week in the headline', async () => {
    // Bought 40 days ago: return window 10 days past, warranty live. Bought 26 days ago: return window closes in 4 days.
    const lamp: Values = { name: 'Desk lamp', retailer: 'Lamp Co', bought: '2026-10-22' };
    app = await mountApp(document.body, deps(await seeded(kettle, lamp)));
    await vi.waitFor(() => expect(shadowAll(list(), 'oss-item')).toHaveLength(2));

    const groups = shadowAll(list(), 'section[data-tone]').map((s) => [s.getAttribute('data-tone'), shadowAll(list(), `section[data-tone="${s.getAttribute('data-tone')}"] oss-item`).length]);
    expect(groups).toEqual([
      ['soon', 1],
      ['fresh', 1],
    ]);
    const kettleCard = shadowAll(list(), 'oss-item').find((i) => shadow(i, '.title')?.textContent === 'Acme kettle');
    expect(shadow(kettleCard, 'oss-pill')?.getAttribute('label') ?? shadow(kettleCard, '.lifespan')?.textContent).not.toBe('Lapsed');
    expect(shadow(kettleCard, '.other .label')?.textContent).toBe('Return window');
    expect(shadow(kettleCard, '.other .stage')?.textContent).toBe('Lapsed');

    expect(document.querySelector('h1')?.textContent).toBe('1 return window closes this week');
    expect(document.querySelector('.ww-hero p')?.textContent).toContain('Desk lamp');
  });

  it('words the headline for warranties, for both kinds, and for a quiet week', async () => {
    const endsSoon: Values = { name: 'Phone case', retailer: 'Case Shop', bought: '2025-11-20' };
    const closesSoon: Values = { name: 'Desk lamp', retailer: 'Lamp Co', bought: '2026-10-22' };
    app = await mountApp(document.body, deps(await seeded(endsSoon)));
    await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('1 warranty ends this week'));
    app.close();
    document.body.replaceChildren();

    app = await mountApp(document.body, deps(await seeded(endsSoon, closesSoon, { ...endsSoon, name: 'Mouse' })));
    await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('1 return window closes and 2 warranties end this week'));
    app.close();
    document.body.replaceChildren();

    app = await mountApp(document.body, deps(await seeded(kettle)));
    await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('Nothing closes this week'));
  });

  it('removes a purchase with "Returned" and brings it back with Undo', async () => {
    app = await mountApp(document.body, deps(await seeded(kettle)));
    await openItem('Acme kettle');
    // The header keeps "Add purchase"; "Returned" sits on the purchase, first in its row of actions.
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Add purchase']);
    const done = document.querySelector('.ww-detail .ww-actions oss-button[data-action="done"]') as HTMLElement;
    expect(done.textContent).toBe('Returned');
    done.click();
    await waitFor(() => shadow(list(), 'oss-empty'));
    expect(document.querySelector('.ww-detail')?.hasAttribute('hidden')).toBe(true);
    expect(toastText()).toBe('Done with Acme kettle');
    toastUndo()?.click();
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(list()?.entries.map((e) => e.values)).toEqual([kettle]);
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

describe('warranty wraith app: detail view and calendar', () => {
  const cards = () => Array.from(document.querySelectorAll<OssLifespan>('.ww-detail oss-lifespan'));

  it('shows one oss-lifespan card per lifespan, the live warranty first and the lapsed return window second', async () => {
    app = await mountApp(document.body, deps(await seeded(kettle)));
    await openItem('Acme kettle');
    expect(cards()).toHaveLength(2);
    expect(cards().map((c) => c.lifespan?.lifespanId)).toEqual(['warranty', 'return_window']);
    expect(cards().map((c) => c.motif)).toEqual(['ghost', 'ghost']);
    expect(cards().map((c) => shadow(c, 'oss-decay')?.getAttribute('motif'))).toEqual(['ghost', 'ghost']);
    expect(cards().map((c) => shadow(c, 'oss-pill')?.getAttribute('label'))).toEqual(['Covered', 'Lapsed']);
    expect(cards().map((c) => shadow(c, 'time')?.getAttribute('datetime'))).toEqual(['2027-10-08', '2026-11-07']);
    expect(shadow(cards()[0], 'section')?.getAttribute('aria-label')).toBe('Warranty: expires in 10 months, Friday 8 October 2027.');
    expect(shadow(cards()[1], 'section')?.getAttribute('aria-label')).toBe('Return window: expired 10 days ago, Saturday 7 November.');
  });

  it('puts the return window first while it is the one that ends first', async () => {
    app = await mountApp(document.body, deps(await seeded({ ...kettle, bought: '2026-11-17' })));
    await openItem('Acme kettle');
    expect(cards().map((c) => c.lifespan?.lifespanId)).toEqual(['return_window', 'warranty']);
  });

  it('explains both dates in the trace', async () => {
    app = await mountApp(document.body, deps(await seeded({ ...kettle, bought: '2026-11-17' })));
    await openItem('Acme kettle');
    const trace = document.querySelector<OssTrace>('.ww-detail oss-trace');
    expect(trace?.evaluation?.lifespans.map((l) => l.lifespanId)).toEqual(['return_window', 'warranty']);
    const text = trace?.shadowRoot?.textContent ?? '';
    expect(text).toContain('Return window');
    expect(text).toContain('Warranty');
    expect(text).toContain('30 days');
    expect(text).toContain('12 months');
  });

  it('shows retailer, bought day, price and model in the meta line, and leaves out what is not set', async () => {
    app = await mountApp(document.body, deps(await seeded({ ...kettle, price: 69.99, model: 'DR-HSH015' }, { name: 'Desk lamp', retailer: 'Lamp Co', bought: '2026-10-22' })));
    await openItem('Acme kettle');
    expect(document.querySelector('.ww-meta')?.textContent).toBe('Corner Shop · bought Thu 8 Oct · $69.99 · Model DR-HSH015');
    (document.querySelector('.ww-back') as HTMLElement).click();
    await openItem('Desk lamp');
    expect(document.querySelector('.ww-meta')?.textContent).toBe('Lamp Co · bought Thu 22 Oct');
  });

  /** Clicks "Add to calendar" once and returns the parsed events of the downloaded file. */
  async function exportCalendar(values: Values) {
    const d = deps(await seeded(values));
    app = await mountApp(document.body, d);
    await openItem(String(values.name));
    const buttons = document.querySelectorAll('.ww-detail [data-action="calendar"]');
    expect(buttons).toHaveLength(1);
    (buttons[0] as HTMLElement).click();
    expect(d.download).toHaveBeenCalledTimes(1);
    const [filename, text, mime] = vi.mocked(d.download as NonNullable<AppDeps['download']>).mock.calls[0] ?? [];
    expect([filename, mime]).toEqual(['warranty-wraith.ics', 'text/calendar']);
    expect(toastText()).toBe('Calendar file saved');
    return new ICAL.Component(ICAL.parse(String(text))).getAllSubcomponents('vevent').map((e) => ({
      summary: String(e.getFirstPropertyValue('summary')),
      day: String(e.getFirstPropertyValue('dtstart')),
      uid: String(e.getFirstPropertyValue('uid')),
      alarms: e.getAllSubcomponents('valarm').map((a) => String(a.getFirstPropertyValue('trigger'))),
    }));
  }

  it('exports the purchase as two events with stable ids and every alarm when all are ahead', async () => {
    const events = await exportCalendar({ ...kettle, bought: '2026-11-17' });
    expect(events).toEqual([
      { summary: 'Acme kettle - Return window', day: '2026-12-17', uid: 'warranty-wraith-seed-1-return_window@ossuary', alarms: ['-P6DT15H', '-P1DT15H'] },
      { summary: 'Acme kettle - Warranty', day: '2027-11-17', uid: 'warranty-wraith-seed-1-warranty@ossuary', alarms: ['-P89DT15H', '-P29DT15H', '-P6DT15H'] },
    ]);
  });

  it('opens the claim sheet from "Claim reminder", with the written claim as readable text, and downloads nothing yet', async () => {
    const d = deps(await seeded({ ...kettle, price: 69.99, model: 'AK-2' }));
    app = await mountApp(document.body, d);
    await openItem('Acme kettle');
    const claim = document.querySelector<HTMLElement>('.ww-detail .ww-actions [data-action="claim"]');
    expect(claim?.textContent).toBe('Claim reminder');
    claim?.click();
    expect(d.download).not.toHaveBeenCalled();
    expect((shadow(sheet(), 'dialog') as HTMLDialogElement | null)?.open).toBe(true);
    expect(shadow(sheet(), 'h2')?.textContent).toBe('Claim reminder');
    const note = shadow(sheet(), '.text')?.textContent ?? '';
    expect(note).toContain('warranty claim for my Acme kettle (model AK-2), bought at Corner Shop on 8 October 2026 for $69.99.');
    expect(note).toContain('Its warranty runs until 8 October 2027.');
    expect(note).toContain('I can provide my receipt.');
    expect(sheetActions().map((a) => a.textContent?.trim())).toEqual(['Copy', 'Email', 'Add to calendar']);
    // Copy is the sheet's one primary pill.
    expect(shadowAll(sheet(), '.foot oss-button[variant="primary"]').map((b) => b.textContent)).toEqual(['Copy']);
  });

  it('copies the claim with "Copy" and says "Copied" in words', async () => {
    const writeText = vi.fn(async () => {});
    clipboard({ writeText });
    app = await mountApp(document.body, deps(await seeded(kettle)));
    await openItem('Acme kettle');
    document.querySelector<HTMLElement>('.ww-detail [data-action="claim"]')?.click();
    action('Copy').click();
    await vi.waitFor(() => expect(shadow(sheet(), '.status')?.textContent).toBe('Copied'));
    expect(shadow(sheet(), '.status')?.getAttribute('role')).toBe('status');
    expect(writeText).toHaveBeenCalledWith(shadow(sheet(), '.text')?.textContent);
    expect((shadow(sheet(), 'dialog') as HTMLDialogElement).open).toBe(true);
  });

  it('selects the claim text for a copy by hand when the clipboard is blocked or missing', async () => {
    clipboard({ writeText: vi.fn(async () => Promise.reject(new Error('NotAllowedError'))) });
    app = await mountApp(document.body, deps(await seeded(kettle)));
    await openItem('Acme kettle');
    document.querySelector<HTMLElement>('.ww-detail [data-action="claim"]')?.click();
    const selectText = vi.spyOn(sheet() as NonNullable<ReturnType<typeof sheet>>, 'selectText');
    action('Copy').click();
    await vi.waitFor(() => expect(shadow(sheet(), '.status')?.textContent).toBe('Select the text and copy it'));
    expect(selectText).toHaveBeenCalledTimes(1);

    clipboard(undefined);
    shadow(sheet(), '.status')!.textContent = '';
    action('Copy').click();
    await vi.waitFor(() => expect(shadow(sheet(), '.status')?.textContent).toBe('Select the text and copy it'));
    expect(selectText).toHaveBeenCalledTimes(2);
  });

  it('makes "Email" a mailto: link with the claim subject and the message as the body, both encoded', async () => {
    app = await mountApp(document.body, deps(await seeded({ ...kettle, name: 'Acme kettle & lid?' })));
    await openItem('Acme kettle & lid?');
    document.querySelector<HTMLElement>('.ww-detail [data-action="claim"]')?.click();
    const email = action('Email');
    expect(email.tagName).toBe('A');
    const href = email.getAttribute('href') ?? '';
    const m = /^mailto:\?subject=([^&]*)&body=([^&]*)$/.exec(href);
    expect(m).not.toBeNull();
    expect(decodeURIComponent(m?.[1] ?? '')).toBe('Warranty claim: Acme kettle & lid?');
    expect(decodeURIComponent(m?.[2] ?? '')).toBe(shadow(sheet(), '.text')?.textContent);
    expect(href).not.toMatch(/[\s\n]/);
  });

  it('saves the claim reminder from the sheet: the warranty only, its alarms and the claim note, and stays open', async () => {
    const d = deps(await seeded({ ...kettle, price: 69.99, model: 'AK-2' }));
    app = await mountApp(document.body, d);
    await openItem('Acme kettle');
    document.querySelector<HTMLElement>('.ww-detail [data-action="claim"]')?.click();
    action('Add to calendar').click();
    expect(d.download).toHaveBeenCalledTimes(1);
    const [filename, text, mime] = vi.mocked(d.download as NonNullable<AppDeps['download']>).mock.calls[0] ?? [];
    expect([filename, mime]).toEqual(['warranty-wraith-claim.ics', 'text/calendar']);
    expect(toastText()).toBe('Claim reminder saved');
    expect((shadow(sheet(), 'dialog') as HTMLDialogElement).open).toBe(true);
    const events = new ICAL.Component(ICAL.parse(String(text))).getAllSubcomponents('vevent');
    expect(events).toHaveLength(1);
    const [event] = events;
    expect(String(event?.getFirstPropertyValue('summary'))).toBe('Warranty claim: Acme kettle');
    expect(String(event?.getFirstPropertyValue('dtstart'))).toBe('2027-10-08');
    expect(event?.getAllSubcomponents('valarm').map((a) => String(a.getFirstPropertyValue('trigger')))).toEqual(['-P89DT15H', '-P29DT15H', '-P6DT15H']);
    expect(event?.getAllSubcomponents('valarm').map((a) => String(a.getFirstPropertyValue('description')))).toEqual([
      'Warranty claim: Acme kettle: 90 days left to claim',
      'Warranty claim: Acme kettle: 30 days left to claim',
      'Warranty claim: Acme kettle: 7 days left to claim',
    ]);
    const note = String(event?.getFirstPropertyValue('description'));
    expect(note).not.toContain('The fault');
    expect(note).toBe(shadow(sheet(), '.text')?.textContent);
  });

  it('closes the claim sheet with Escape or Close and gives focus back to "Claim reminder"', async () => {
    app = await mountApp(document.body, deps(await seeded(kettle)));
    await openItem('Acme kettle');
    const claim = () => document.querySelector<HTMLElement>('.ww-detail [data-action="claim"]') as HTMLElement;
    const onClaim = () => claim().contains(document.activeElement) || deepActiveElement() === claim().shadowRoot?.querySelector('button');
    for (const how of ['escape', 'close'] as const) {
      claim().focus();
      claim().click();
      const dialog = shadow(sheet(), 'dialog') as HTMLDialogElement;
      expect(dialog.open).toBe(true);
      if (how === 'escape') dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
      else (shadow(sheet(), '.head oss-button') as HTMLElement).click();
      expect(dialog.open).toBe(false);
      expect(onClaim(), how).toBe(true);
    }
  });

  it('shows no claim reminder once the warranty has lapsed', async () => {
    app = await mountApp(document.body, deps(await seeded({ ...kettle, bought: '2025-01-10' })));
    await openItem('Acme kettle');
    expect(document.querySelector('.ww-detail [data-action="calendar"]')).not.toBeNull();
    expect(document.querySelector('.ww-detail [data-action="claim"]')).toBeNull();
  });

  it('leaves out the alarms that are already past', async () => {
    // The return window closes on Sat 21 Nov, so its 7-day alarm (Sat 14 Nov) is past and the 2-day one remains.
    const events = await exportCalendar({ ...kettle, bought: '2026-10-22' });
    expect(events.map((e) => [e.day, e.alarms])).toEqual([
      ['2026-11-21', ['-P1DT15H']],
      ['2027-10-22', ['-P89DT15H', '-P29DT15H', '-P6DT15H']],
    ]);
  });
});

describe('warranty wraith app: recall banner, dismissal and home line', () => {
  // Two rows copied from the committed recalls.json, and one more in the same shape.
  const dreo: Recall = {
    id: '27054',
    date: '2026-10-29',
    title: 'DREO Recalls DR-HSH015 Space Heaters Due to Fire and Burn Hazards',
    hazard: 'The recalled space heaters can overheat and ignite, posing fire and burn hazards.',
    url: 'https://www.cpsc.gov/Recalls/2027/DREO-Recalls-DR-HSH015-Space-Heaters-Due-to-Fire-and-Burn-Hazards',
    names: ['DREO Space Heaters, model DR-HSH015'],
    brands: ['Hesung Innovation Corp', 'DREO'],
    models: [],
  };
  const vornado: Recall = {
    id: '26532',
    date: '2026-06-04',
    title: 'Vornado Air Recalls SRTH Small Room Tower Heaters Due to Fire Hazard',
    hazard: "The recalled heater's fan blade can detach from the motor shaft, which can cause the fan to slow or stop, leading to overheating and melting of the enclosure an",
    url: 'https://www.cpsc.gov/Recalls/2026/Vornado-Air-Recalls-SRTH-Small-Room-Tower-Heaters-Due-to-Fire-Hazard',
    names: ['SRTH Small Room Tower Heaters'],
    brands: ['Vornado Air'],
    models: [],
  };
  const dreoOther: Recall = { ...dreo, id: '27101', date: '2026-11-05', names: ['DREO Space Heaters, model DR-HSH004'], url: 'https://www.cpsc.gov/Recalls/2027/DREO-Recalls-DR-HSH004' };
  const heater: Values = { name: 'DREO space heater', retailer: 'Target', bought: '2026-11-06', model: 'DR-HSH015' };
  const recalls = [dreo, vornado];

  const banners = () => Array.from(document.querySelectorAll<OssBanner>('.ww-detail oss-banner'));
  const homeLine = () => document.querySelector<OssBanner>('.ww-home oss-banner[variant="line"]:not([hidden])');
  const notMine = (b: Element | undefined) => b?.querySelector('[data-action="dismiss"]') as HTMLElement;
  const dismissedOf = () => list()?.entries.find((e) => e.values.name === heater.name)?.values.recalls_dismissed;

  it('shows one status banner per match with the notice link and "Not my model"', async () => {
    app = await mountApp(document.body, deps(await seeded(heater), { recalls: [dreo, vornado, dreoOther] }));
    await openItem('DREO space heater');
    expect(banners()).toHaveLength(2);
    expect(banners().map((b) => b.getAttribute('tone'))).toEqual(['urgent', 'urgent']);
    expect(banners().map((b) => b.heading)).toEqual(['Possible recall match', 'Possible recall match']);
    expect(banners().map((b) => b.text)).toEqual([
      'CPSC 27101: DREO Space Heaters, model DR-HSH004. The recalled space heaters can overheat and ignite, posing fire and burn hazards.',
      'CPSC 27054: DREO Space Heaters, model DR-HSH015. The recalled space heaters can overheat and ignite, posing fire and burn hazards.',
    ]);
    expect(shadow(banners()[0], '[role="status"]')).not.toBeNull();
    const link = banners()[1]?.querySelector('a[slot="actions"]');
    expect(link?.textContent).toBe('Read notice');
    expect(link?.getAttribute('href')).toBe(dreo.url);
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(notMine(banners()[1])?.textContent).toBe('Not my model');
    expect(notMine(banners()[1])?.getAttribute('slot')).toBe('actions');
    // The banners sit above the countdown cards.
    const first = document.querySelector('.ww-detail oss-banner');
    const card = document.querySelector('.ww-detail oss-lifespan');
    expect(first && card && first.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hides a dismissed notice, keeps it hidden after a remount, and brings it back with Undo', async () => {
    const indexedDB = await seeded(heater);
    app = await mountApp(document.body, deps(indexedDB, { recalls }));
    await openItem('DREO space heater');
    expect(banners()).toHaveLength(1);
    notMine(banners()[0]).click();
    await vi.waitFor(() => expect(banners()).toHaveLength(0));
    expect(dismissedOf()).toBe('27054');
    expect(toastText()).toBe('Recall notice hidden');

    app.close();
    document.body.replaceChildren();
    app = await mountApp(document.body, deps(indexedDB, { recalls }));
    await openItem('DREO space heater');
    expect(banners()).toHaveLength(0);
    expect(homeLine()).toBeNull();

    // A second notice is added to the list, and Undo takes only that one back off.
    app.close();
    document.body.replaceChildren();
    app = await mountApp(document.body, deps(indexedDB, { recalls: [dreo, dreoOther] }));
    await openItem('DREO space heater');
    notMine(banners()[0]).click();
    await vi.waitFor(() => expect(dismissedOf()).toBe('27054 27101'));
    toastUndo()?.click();
    await vi.waitFor(() => expect(dismissedOf()).toBe('27054'));
    expect(banners().map((b) => b.text.slice(0, 10))).toEqual(['CPSC 27101']);
  });

  it('removes the dismissed field again when Undo leaves it empty', async () => {
    app = await mountApp(document.body, deps(await seeded(heater), { recalls }));
    await openItem('DREO space heater');
    notMine(banners()[0]).click();
    await vi.waitFor(() => expect(dismissedOf()).toBe('27054'));
    toastUndo()?.click();
    await vi.waitFor(() => expect(banners()).toHaveLength(1));
    expect(list()?.entries[0]?.values).toEqual(heater);
  });

  it('keeps a dismissal through a backup and restore', async () => {
    const indexedDB = await seeded({ ...heater, recalls_dismissed: '27054' });
    const from = await openStore(boneSpec, { newId: () => 'x', nowIso: () => '2026-11-17T08:00:00.000Z', indexedDB });
    if (!from.ok) throw new Error('store did not open');
    const backup = await from.value.exportBackup();
    from.value.close();
    if (!backup.ok) throw new Error('no backup');
    const fresh = new IDBFactory();
    const to = await openStore(boneSpec, { newId: () => 'y', nowIso: () => '2026-11-17T08:00:00.000Z', indexedDB: fresh });
    if (!to.ok) throw new Error('store did not open');
    expect((await to.value.importBackup(JSON.stringify(backup.value), 'merge')).ok).toBe(true);
    to.value.close();

    app = await mountApp(document.body, deps(fresh, { recalls }));
    await openItem('DREO space heater');
    expect(banners()).toHaveLength(0);
    expect(dismissedOf()).toBe('27054');
  });

  it('shows one home line that counts the open matches, names the purchases and opens the first one', async () => {
    const lamp: Values = { name: 'Desk lamp', retailer: 'Lamp Co', bought: '2026-10-22' };
    app = await mountApp(document.body, deps(await seeded(lamp, heater), { recalls }));
    const line = await waitFor(() => homeLine());
    expect(document.querySelectorAll('.ww-home oss-banner:not([hidden])')).toHaveLength(1);
    expect(line.text).toBe('1 possible recall · DREO space heater');
    expect(shadow(line, 'button')).not.toBeNull();
    (shadow(line, 'button') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.ww-detail:not([hidden]) h1')?.textContent).toBe('DREO space heater'));
  });

  it('counts every open match across purchases in the home line', async () => {
    const tower: Values = { name: 'Vornado Air small room tower heater', retailer: 'Walmart', bought: '2026-11-01' };
    app = await mountApp(document.body, deps(await seeded(heater, tower), { recalls: [dreo, vornado, dreoOther] }));
    const line = await waitFor(() => homeLine());
    expect(line.text).toMatch(/^3 possible recalls · /);
    expect(line.text).toContain('DREO space heater');
    expect(line.text).toContain('Vornado Air small room tower heater');
  });

  it('shows no line and no "0" when nothing matches or every match is dismissed', async () => {
    const lamp: Values = { name: 'Desk lamp', retailer: 'Lamp Co', bought: '2026-10-22' };
    app = await mountApp(document.body, deps(await seeded(lamp, { ...heater, recalls_dismissed: '27054' }), { recalls }));
    await vi.waitFor(() => expect(shadowAll(list(), 'oss-item')).toHaveLength(2));
    expect(homeLine()).toBeNull();
    expect(document.querySelector('.ww-home')?.textContent).not.toMatch(/\b0 possible/);
    await openItem('DREO space heater');
    expect(banners()).toHaveLength(0);
  });

  it('keeps the banner and says so when hiding the notice fails', async () => {
    const indexedDB = await seeded(heater);
    app = await mountApp(document.body, deps(indexedDB, { recalls }));
    await openItem('DREO space heater');
    // Another tab removes the purchase, so the update fails.
    const other = await openStore(boneSpec, { newId: () => 'z', nowIso: () => '2026-11-17T08:00:00.000Z', indexedDB });
    if (!other.ok) throw new Error('store did not open');
    await other.value.remove('seed-1');
    other.value.close();
    notMine(banners()[0]).click();
    await vi.waitFor(() => expect(toastText()).toBe('Could not hide the notice. Try again.'));
    expect(banners()).toHaveLength(1);
  });
});

describe('warranty wraith app: the claim sheet chooses its message', () => {
  // A recall record in the shape of the rebuilt recalls.json (with remedies), and the same without the field.
  const dreo: Recall = {
    id: '27054',
    date: '2026-10-29',
    title: 'DREO Recalls DR-HSH015 Space Heaters Due to Fire and Burn Hazards',
    hazard: 'The recalled space heaters can overheat and ignite, posing fire and burn hazards.',
    url: 'https://www.cpsc.gov/Recalls/2027/DREO-Recalls-DR-HSH015-Space-Heaters-Due-to-Fire-and-Burn-Hazards',
    names: ['DREO Space Heaters, model DR-HSH015'],
    brands: ['Hesung Innovation Corp', 'DREO'],
    models: [],
    remedies: ['Repair', 'Refund'],
  };
  const { remedies: _, ...dreoOld } = dreo;
  // Bought on 1 Aug 2026: the 30-day return window closed on 31 Aug, the warranty runs to 1 Aug 2027.
  const heater: Values = { name: 'DREO space heater', retailer: 'Target', bought: '2026-08-01', model: 'DR-HSH015' };
  const claim = () => document.querySelector<HTMLElement>('.ww-detail [data-action="claim"]');
  const text = () => shadow(sheet(), '.text')?.textContent ?? '';
  const title = () => shadow(sheet(), 'h2')?.textContent;
  const subjectOf = () => decodeURIComponent(/subject=([^&]*)/.exec(action('Email').getAttribute('href') ?? '')?.[1] ?? '');
  const downloaded = (d: AppDeps) => vi.mocked(d.download as NonNullable<AppDeps['download']>).mock.calls;

  async function openClaim(items: Values[], extra: Partial<AppDeps>, name = 'DREO space heater'): Promise<AppDeps> {
    const d = deps(await seeded(...items), extra);
    app = await mountApp(document.body, d);
    await openItem(name);
    claim()?.click();
    return d;
  }

  it('asks for the recall remedy when a possible match is open and the return window is closed', async () => {
    const d = await openClaim([heater], { recalls: [dreo] });
    expect(title()).toBe('Recall remedy request');
    expect(text()).toBe(
      [
        'Hello,',
        '',
        `My DREO space heater (model DR-HSH015), bought at Target on 1 August 2026, may be covered by CPSC recall 27054: ${dreo.title}`,
        `Notice: ${dreo.url}`,
        '',
        'Please provide the remedy the notice states: a repair or a refund.',
        'I can provide my receipt.',
      ].join('\n'),
    );
    expect(sheetActions().map((a) => a.textContent?.trim())).toEqual(['Copy', 'Email', 'Add to calendar']);
    expect(subjectOf()).toBe('Recall remedy request: DREO space heater');
    expect(decodeURIComponent(/body=(.*)$/.exec(action('Email').getAttribute('href') ?? '')?.[1] ?? '')).toBe(text());
    expect(downloaded(d)).toHaveLength(0);
  });

  it('asks what remedy the recall offers when the recall data has no remedies', async () => {
    await openClaim([heater], { recalls: [dreoOld] });
    expect(title()).toBe('Recall remedy request');
    expect(text()).toContain('CPSC recall 27054');
    expect(text()).toContain('Please tell me what remedy the recall offers.');
    expect(text()).not.toMatch(/undefined|null|attached/);
  });

  it('uses the match with the highest score when there are several', async () => {
    const other: Recall = { ...dreo, id: '27101', title: 'DREO Recalls DR-HSH004 Space Heaters', names: ['DREO Space Heaters, model DR-HSH004'], url: 'https://www.cpsc.gov/Recalls/2027/DREO-Recalls-DR-HSH004', remedies: ['Replace'] };
    await openClaim([heater], { recalls: [other, dreo] });
    expect(text()).toContain('CPSC recall 27054:');
    expect(text()).not.toContain('27101');
  });

  it('goes back to the warranty claim once the match is dismissed with "Not my model"', async () => {
    const d = deps(await seeded(heater), { recalls: [dreo] });
    app = await mountApp(document.body, d);
    await openItem('DREO space heater');
    (document.querySelector('.ww-detail [data-action="dismiss"]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.ww-detail oss-banner')).toBeNull());
    claim()?.click();
    expect(title()).toBe('Claim reminder');
    expect(text()).toContain('I would like to make a warranty claim for my DREO space heater (model DR-HSH015), bought at Target on 1 August 2026.');
    expect(text()).not.toContain('27054');
    expect(subjectOf()).toBe('Warranty claim: DREO space heater');
  });

  it('keeps the warranty claim for a purchase with no recall match', async () => {
    await openClaim([{ ...heater, name: 'Desk lamp', model: 'L-1' }], { recalls: [dreo] }, 'Desk lamp');
    expect(title()).toBe('Claim reminder');
    expect(text()).toContain('warranty claim for my Desk lamp');
  });

  it('offers a return request, titled "Return it", while the return window is open, even with a recall match', async () => {
    // Bought on 6 Nov 2026: the window ends on 6 Dec.
    const d = await openClaim([{ ...heater, bought: '2026-11-06' }], { recalls: [dreo] });
    expect(title()).toBe('Return it');
    expect(text()).toBe(
      [
        'Hello,',
        '',
        'I would like to return my DREO space heater (model DR-HSH015), bought at Target on 6 November 2026 within the return window ending 6 December 2026.',
        '',
        'Please let me know how to send it back and how I will be refunded.',
        'I can provide my receipt.',
      ].join('\n'),
    );
    expect(subjectOf()).toBe('Return request: DREO space heater');
    expect(sheetActions().map((a) => a.textContent?.trim())).toEqual(['Copy', 'Email', 'Add to calendar']);
    expect(downloaded(d)).toHaveLength(0);
  });

  it('copies the message the sheet shows, whatever its kind', async () => {
    const writeText = vi.fn(async () => {});
    clipboard({ writeText });
    await openClaim([heater], { recalls: [dreo] });
    action('Copy').click();
    await vi.waitFor(() => expect(shadow(sheet(), '.status')?.textContent).toBe('Copied'));
    expect(writeText).toHaveBeenCalledWith(text());
    expect(text()).toContain('CPSC recall 27054');
  });

  it('saves a calendar file only when "Add to calendar" is pressed, the same warranty reminder in every kind', async () => {
    for (const [values, recalls, kind] of [
      [heater, [dreo], 'Recall remedy request'],
      [{ ...heater, bought: '2026-11-06' }, [dreo], 'Return it'],
      [heater, [], 'Claim reminder'],
    ] as const) {
      const d = await openClaim([{ ...values }], { recalls: [...recalls] });
      expect(title()).toBe(kind);
      action('Copy').click();
      expect(downloaded(d)).toHaveLength(0);
      action('Add to calendar').click();
      expect(downloaded(d)).toHaveLength(1);
      const [filename, ics, mime] = downloaded(d)[0] ?? [];
      expect([filename, mime]).toEqual(['warranty-wraith-claim.ics', 'text/calendar']);
      const events = new ICAL.Component(ICAL.parse(String(ics))).getAllSubcomponents('vevent');
      expect(events).toHaveLength(1);
      expect(String(events[0]?.getFirstPropertyValue('summary'))).toBe('Warranty claim: DREO space heater');
      expect(String(events[0]?.getFirstPropertyValue('description'))).toContain('I would like to make a warranty claim for my DREO space heater');
      expect(toastText()).toBe('Claim reminder saved');
      app?.close();
      app = undefined;
      document.body.replaceChildren();
    }
  });

  it('opens the recall request for the Harkla sensory swing sample, from the bundled recall list', async () => {
    const bundled = (await import('./data/recalls.json')).default as Recall[];
    const d = deps(new IDBFactory(), { samples, recalls: bundled, storage: { getItem: () => null, setItem: () => {} } });
    app = await mountApp(document.body, d);
    await openItem('Harkla sensory swing');
    claim()?.click();
    expect(title()).toBe('Recall remedy request');
    expect(text()).toContain('My Harkla sensory swing, bought at Online marketplace on 3 October 2026 for $129, may be covered by CPSC recall 27060:');
    expect(text()).toContain('Notice: https://www.cpsc.gov/Recalls/2027/Harkla-Recalls-Childrens-Sensory-Swings');
    // The remedy line reads the rebuilt data when it has the field, and asks otherwise; either way it names the recall.
    expect(text()).toMatch(/Please (provide the remedy the notice states: a repair\.|tell me what remedy the recall offers\.)/);
    expect(downloaded(d)).toHaveLength(0);
  });
});

describe('warranty wraith app: import and backup', () => {
  const shell = () => document.querySelector('oss-shell');
  const importOpen = () => shadow(document.querySelector('oss-import'), 'dialog')?.hasAttribute('open') ?? false;
  const backupView = () => document.querySelector<HTMLElement>('.ww-backup');
  const tab = (label: string) => shadowAll(shell(), '.top-nav button').find((b) => b.textContent === label) as HTMLElement;
  const backupAction = (name: string) => backupView()?.querySelector(`[data-action="${name}"]`) as HTMLElement;

  it('opens oss-import from the Import tab and from the empty state link, with no "Required." text', async () => {
    app = await mountApp(document.body, deps());
    const empty = await waitFor(() => shadow(list(), 'oss-empty'));
    (shadow(empty, 'oss-button[variant="link"]') as HTMLElement).click();
    expect(importOpen()).toBe(true);
    expect(document.querySelector('oss-import')?.shadowRoot?.textContent).not.toContain('Required.');
    (shadow(document.querySelector('oss-import'), '.head oss-button') as HTMLElement).click();
    expect(importOpen()).toBe(false);

    tab('Import').click();
    expect(importOpen()).toBe(true);
    expect(document.querySelector('oss-import')?.shadowRoot?.textContent).not.toContain('Required.');
  });

  it('shows the Backup screen with a backup download, a restore control and an "Import a list" action', async () => {
    const d = deps(await seeded({ ...kettle, recalls_dismissed: '27054' }));
    app = await mountApp(document.body, d);
    await waitFor(() => shadow(list(), 'oss-item'));
    tab('Backup').click();
    expect(backupView()?.hidden).toBe(false);
    expect(document.querySelector<HTMLElement>('.ww-home')?.hidden).toBe(true);
    expect(shell()?.getAttribute('current')).toBe('backup');
    expect(primaryPill()).toHaveLength(0);
    expect(backupView()?.querySelectorAll('oss-button[variant="primary"]')).toHaveLength(1);

    backupAction('backup').click();
    await vi.waitFor(() => expect(d.download).toHaveBeenCalledTimes(1));
    const [filename, text, mime] = vi.mocked(d.download as NonNullable<AppDeps['download']>).mock.calls[0] ?? [];
    expect([filename, mime]).toEqual(['warranty-wraith-backup.json', 'application/json']);
    const backup = JSON.parse(String(text)) as { items: { values: Values }[] };
    expect(backup.items.map((i) => i.values)).toEqual([{ ...kettle, recalls_dismissed: '27054' }]);
    expect(toastText()).toBe('Backup file saved');

    backupAction('import').click();
    expect(importOpen()).toBe(true);
  });

  it('restores a chosen backup file through the store and refreshes the list', async () => {
    const source = await seeded({ ...kettle, recalls_dismissed: '27054' });
    const from = await openStore(boneSpec, { newId: () => 'x', nowIso: () => '2026-11-17T08:00:00.000Z', indexedDB: source });
    if (!from.ok) throw new Error('store did not open');
    const backup = await from.value.exportBackup();
    from.value.close();
    if (!backup.ok) throw new Error('no backup');

    app = await mountApp(document.body, deps());
    await waitFor(() => shadow(list(), 'oss-empty'));
    tab('Backup').click();
    const input = backupView()?.querySelector('input[type="file"]') as HTMLInputElement;
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    backupAction('restore').click();
    expect(click).toHaveBeenCalled();
    Object.defineProperty(input, 'files', { value: [new File([JSON.stringify(backup.value)], 'backup.json', { type: 'application/json' })], configurable: true });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(toastText()).toBe('Restored 1 purchase'));
    expect(list()?.entries.map((e) => e.values)).toEqual([{ ...kettle, recalls_dismissed: '27054' }]);
  });

  it('says inline, as an alert with a retry, when the chosen file is not a backup', async () => {
    app = await mountApp(document.body, deps());
    await waitFor(() => shadow(list(), 'oss-empty'));
    tab('Backup').click();
    const input = backupView()?.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File(['not json'], 'notes.txt')], configurable: true });
    input.dispatchEvent(new Event('change'));
    const note = await waitFor(() => backupView()?.querySelector('oss-note[tone="error"]'), 'restore error');
    expect(note.getAttribute('text')).toBeTruthy();
    expect(note.getAttribute('action')).toBe('Choose another file');
    expect(shadow(note, '[role="alert"]')).not.toBeNull();
    expect(toastText()).toBeFalsy();
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    note.dispatchEvent(new CustomEvent('oss-action'));
    expect(click).toHaveBeenCalledTimes(1);
    expect(backupView()?.querySelector('oss-note[tone="error"]')).toBeNull();
  });

  it('goes back to the purchases from the Items tab', async () => {
    app = await mountApp(document.body, deps(await seeded(kettle)));
    await waitFor(() => shadow(list(), 'oss-item'));
    tab('Backup').click();
    tab('Items').click();
    expect(backupView()?.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>('.ww-home')?.hidden).toBe(false);
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Add purchase']);
  });

  it('shows "Required." only as an error after an invalid save', async () => {
    app = await mountApp(document.body, deps());
    const empty = await waitFor(() => shadow(list(), 'oss-empty'));
    (shadow(empty, 'oss-button[variant="primary"]') as HTMLElement).click();
    expect(sheet()?.shadowRoot?.textContent).not.toContain('Required.');
    (shadow(sheet(), '.foot oss-button') as HTMLElement).click();
    const name = sheetFields().find((f) => f.field?.key === 'name');
    expect(name?.shadowRoot?.textContent).toContain('Required.');
  });
});

describe('warranty wraith app: the recall list', () => {
  const recall: Recall = {
    id: '27054',
    date: '2026-10-29',
    title: 'DREO Recalls DR-HSH015 Space Heaters',
    hazard: 'The recalled space heaters can overheat.',
    url: 'https://www.cpsc.gov/Recalls/2027/DREO',
    names: ['DREO Space Heaters, model DR-HSH015'],
    brands: ['DREO'],
    models: [],
  };
  const heater: Values = { name: 'DREO space heater', bought: '2026-11-06' };
  const source = () => document.querySelector<HTMLElement>('.ww-hero .ww-source');
  const recallError = () => document.querySelector('.ww-home oss-note[tone="error"]');
  const line = () => document.querySelector<OssBanner>('.ww-home oss-banner[variant="line"]');

  it('names the day of the CPSC snapshot in the home hero, read from bone.json', async () => {
    app = await mountApp(document.body, deps(await seeded(heater)));
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(boneSpec.sources?.find((s) => s.id === 'cpsc_recalls')?.retrievedOn).toBe('2026-11-17');
    expect(source()?.textContent).toBe('Checked against the US CPSC recall list of 17 November 2026.');
    expect(source()?.hidden).toBe(false);
  });

  it('loads the bundled list on its own, and matches against it', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'DREO Space Heater', model: 'DR-HSH015', bought: '2026-11-06' })));
    await vi.waitFor(() => expect(line()?.hidden).toBe(false));
    expect(recallError()).toBeNull();
  });

  it('says inline, as an alert with a retry, when the list cannot be loaded, and Try again matches again', async () => {
    const loadRecalls = vi.fn<() => Promise<readonly Recall[]>>().mockRejectedValueOnce(new Error('chunk failed')).mockResolvedValue([recall]);
    app = await mountApp(document.body, deps(await seeded(heater), { loadRecalls }));
    const note = await waitFor(recallError, 'recall error');
    expect(note.getAttribute('text')).toBe('Recall notices could not be loaded, so purchases are not checked for recalls.');
    expect(note.getAttribute('action')).toBe('Try again');
    expect(shadow(note, '[role="alert"]')).not.toBeNull();
    expect(source()?.hidden).toBe(true);
    expect(line()?.hidden).toBe(true);
    expect(shadowAll(list(), 'oss-item')).toHaveLength(1);

    note.dispatchEvent(new CustomEvent('oss-action'));
    await vi.waitFor(() => expect(line()?.hidden).toBe(false));
    expect(loadRecalls).toHaveBeenCalledTimes(2);
    expect(recallError()).toBeNull();
    expect(source()?.hidden).toBe(false);
    expect(line()?.text).toMatch(/^1 possible recall · DREO space heater$/);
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

describe('warranty wraith app: live regions', () => {
  const recall: Recall = {
    id: '27054',
    date: '2026-10-29',
    title: 'DREO Recalls DR-HSH015 Space Heaters',
    hazard: 'The recalled space heaters can overheat.',
    url: 'https://www.cpsc.gov/Recalls/2027/DREO',
    names: ['DREO Space Heaters, model DR-HSH015'],
    brands: ['DREO'],
    models: [],
  };

  it('keeps live regions to the toast and the recall banners, polite, none around a countdown', async () => {
    app = await mountApp(document.body, deps(await seeded({ name: 'DREO Space Heater', retailer: 'Corner Shop', bought: '2026-11-10' }), { recalls: [recall] }));
    await waitFor(() => shadow(list(), 'oss-item'));
    (document.querySelector('oss-toast') as unknown as { show(m: string): void }).show('Saved');
    const check = () => {
      const regions = liveRegions(document);
      for (const { host, el } of regions) {
        expect(['oss-toast', 'oss-banner'], host).toContain(host);
        expect(el.getAttribute('role'), host).toBe('status');
        expect(el.getAttribute('aria-live'), host).toBe('polite');
        expect(el.querySelector('time, .count, .value'), host).toBeNull();
      }
      return regions.map((r) => r.host).sort();
    };
    expect(check()).toEqual(['oss-banner', 'oss-toast']);
    await openItem('DREO Space Heater');
    expect(check()).toEqual(['oss-banner', 'oss-banner', 'oss-toast']);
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
    expect(listed().some((i) => i.shadowRoot?.textContent?.includes('Air fryer'))).toBe(true);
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

describe('warranty wraith app: stage alerts', () => {
  // Return window 30 days from 2026-10-20: ends 2026-11-19. Warranty 12 months: ends 2027-10-20.
  const blender: Values = { name: 'Acme blender', bought: '2026-10-20', return_days: 30, warranty_months: 12 };
  // Return window long gone. Warranty 7 months from 2026-05-20: ends 2026-12-20.
  const toaster: Values = { name: 'Old toaster', bought: '2026-05-20', return_days: 30, warranty_months: 7 };

  it('puts the warnings control in the top bar and asks for nothing on load', async () => {
    const n = notifications();
    app = await mountApp(document.body, deps(await seeded(blender), { alerts: n.env, storage: memoryStorage(), recalls: [] }));
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(alertsControl()?.getAttribute('slot')).toBe('actions');
    expect(alertsControl()?.parentElement).toBe(document.querySelector('oss-shell'));
    expect(alertsWord()).toBe('Warn me');
    expect(n.seen.asked).toBe(0);
    expect(n.seen.shown).toEqual([]);
    expect(primaryPill().map((b) => b.textContent)).toEqual(['Add purchase']);
  });

  it('turns on with a press, asks once, and says so in the toast, with the limits next to the control', async () => {
    const n = notifications();
    app = await mountApp(document.body, deps(await seeded(blender), { alerts: n.env, storage: memoryStorage(), recalls: [] }));
    await waitFor(() => shadow(list(), 'oss-item'));
    pressAlerts();
    await vi.waitFor(() => expect(toastText()).toBe('Warnings on'));
    expect(n.seen.asked).toBe(1);
    expect(alertsWord()).toBe('Warnings on');
    expect(shadow(alertsControl(), '.card')?.textContent).toContain('When it is closed nothing is sent, and the next open catches up.');
  });

  it('says so when the browser has no notifications', async () => {
    app = await mountApp(document.body, deps(await seeded(blender), { alerts: { Notification: undefined }, storage: memoryStorage(), recalls: [] }));
    await waitFor(() => shadow(list(), 'oss-item'));
    expect(alertsWord()).toBe('Warnings unavailable');
    pressAlerts();
    expect(toastText()).toBeUndefined();
    expect(shadow(alertsControl(), '.state')?.textContent).toBe('This browser has no notifications.');
  });

  it('on the next open announces what crossed in either countdown, as one summary', async () => {
    const indexedDB = await seeded(blender, toaster);
    const storage = memoryStorage();
    const n = notifications();

    app = await mountApp(document.body, deps(indexedDB, { clock: () => new Date(2026, 10, 10, 9, 30), alerts: n.env, storage, recalls: [] }));
    await waitFor(() => shadowAll(list(), 'oss-item').length === 2 || null);
    pressAlerts();
    await vi.waitFor(() => expect(alertsWord()).toBe('Warnings on'));
    expect(n.seen.shown).toMatchObject([{ options: { tag: 'warranty-wraith:opt-in' } }]); // the opt-in notification
    n.seen.shown.length = 0;
    app.close();
    expect(n.seen.timers.size).toBe(0);
    document.body.replaceChildren();

    // 25 Nov: the blender's return window has lapsed, the toaster's warranty is Closing (25 days left).
    app = await mountApp(document.body, deps(indexedDB, { clock: () => new Date(2026, 10, 25, 9, 30), alerts: n.env, storage, recalls: [] }));
    await vi.waitFor(() => expect(n.seen.shown).toHaveLength(1));
    expect(n.seen.shown[0]).toMatchObject({
      title: 'Warranty Wraith: 2 things changed while you were away',
      options: { body: 'Acme blender (Lapsed), Old toaster (Closing)', tag: 'warranty-wraith:summary' },
    });
  });

  it('announces one crossing on its own, with the countdown it belongs to', async () => {
    const indexedDB = await seeded(blender);
    const storage = memoryStorage();
    const n = notifications();
    app = await mountApp(document.body, deps(indexedDB, { clock: () => new Date(2026, 10, 10, 9, 30), alerts: n.env, storage, recalls: [] }));
    await waitFor(() => shadow(list(), 'oss-item'));
    pressAlerts();
    await vi.waitFor(() => expect(alertsWord()).toBe('Warnings on'));
    n.seen.shown.length = 0; // the opt-in notification
    app.close();
    document.body.replaceChildren();

    // 18 Nov: one day of the return window left, so Last days. The warranty has not moved.
    app = await mountApp(document.body, deps(indexedDB, { clock: () => new Date(2026, 10, 18, 9, 30), alerts: n.env, storage, recalls: [] }));
    await vi.waitFor(() => expect(n.seen.shown).toHaveLength(1));
    expect(n.seen.shown[0]).toMatchObject({
      title: 'Acme blender',
      options: { body: 'Last days. Return window ends tomorrow.', tag: 'warranty-wraith:seed-1:return_window' },
    });
  });
});
