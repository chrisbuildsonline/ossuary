// @vitest-environment happy-dom
// The gutter (DESIGN.md section 5): a card that crosses into dead plays its last breath once, in every app.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Now } from '../../engine/evaluate';
import { type Entry, entry, gizmo, now, widget, widgets } from '../../testing/ui-fixtures';
import { seenKey } from '../haunt';
import { motifSvg } from '../motifs/index';
import './oss-decay';
import './oss-item';
import './oss-list';
import type { OssItem } from './oss-item';
import { OssItem as ItemClass } from './oss-item';
import type { OssList } from './oss-list';

const later: Now = { day: '2026-11-16' }; // the urgent Red widget (w2) has died by then
const red = (at: Now = now): Entry => entry(widget, 'w2', { name: 'Red widget', place: 'cold', made: '2026-11-01' }, at);
const blue = (at: Now = now): Entry => entry(widget, 'w1', { name: 'Blue widget', place: 'cold', made: '2026-11-04', opened: 'no' }, at);

function store(): Pick<Storage, 'getItem' | 'setItem'> & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

function list(memory = store(), layout: 'grid' | 'rows' = 'grid'): OssList {
  const el = document.createElement('oss-list') as OssList;
  el.setAttribute('layout', layout);
  Object.assign(el, { memory, spec: widget, now, entries: [] });
  document.body.append(el);
  return el;
}

const dying = (el: OssList) => Array.from(el.shadowRoot?.querySelectorAll('oss-item[dying]') ?? []).map((i) => i.getAttribute('data-id'));
const deadBody = (el: OssList) => el.shadowRoot?.querySelector<HTMLElement>('section[data-tone="dead"] .grid, section[data-tone="dead"] .rows');

beforeEach(() => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(min-width: 900px)', addEventListener() {}, removeEventListener() {} })));
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('oss-list: when a card dies', () => {
  it('marks the card that was alive on the last render and is dead now, and opens the dead group to show it', () => {
    const el = list();
    el.entries = [red(), blue()];
    expect(dying(el)).toEqual([]);
    Object.assign(el, { now: later, entries: [red(later), blue(later)] });
    expect(dying(el)).toEqual(['w2']);
    expect(deadBody(el)?.hidden).toBe(false);
  });

  it('plays once: the next render of the same dead card is static', () => {
    const el = list();
    el.entries = [red()];
    Object.assign(el, { now: later, entries: [red(later)] });
    expect(dying(el)).toEqual(['w2']);
    el.entries = [red(later)];
    expect(dying(el)).toEqual([]);
  });

  it('remembers across visits, so a card that died while the app was closed plays on the next open', () => {
    const memory = store();
    list(memory).entries = [red()];
    document.body.replaceChildren();
    const next = list(memory);
    Object.assign(next, { now: later, entries: [red(later)] });
    expect(dying(next)).toEqual(['w2']);
    // A reload of the already-dead card stays quiet.
    document.body.replaceChildren();
    const again = list(memory);
    Object.assign(again, { now: later, entries: [red(later)] });
    expect(dying(again)).toEqual([]);
  });

  it('keeps the memory per app and only for the items on the list', () => {
    const memory = store();
    const el = list(memory);
    el.entries = widgets();
    expect(JSON.parse(memory.data[seenKey(widget.id)] ?? '{}')).toEqual({ w1: 'soon', w2: 'urgent', w3: 'fresh', w4: 'dead' });
    el.entries = [blue()];
    expect(JSON.parse(memory.data[seenKey(widget.id)] ?? '{}')).toEqual({ w1: 'soon' });
  });

  it('never haunts a card it has not seen alive: a first visit, an import, or a reload of the dead', () => {
    const el = list();
    Object.assign(el, { now: later, entries: [red(later)] });
    expect(dying(el)).toEqual([]);
    // The dead group is open by default, so the ghost card is shown, just without the gutter.
    expect(deadBody(el)?.hidden).toBe(false);
  });

  it('does not forget the alive state on an empty render (before the store has loaded)', () => {
    const memory = store();
    const el = list(memory);
    el.entries = [red()];
    el.entries = [];
    Object.assign(el, { now: later, entries: [red(later)] });
    expect(dying(el)).toEqual(['w2']);
  });

  it('waits while the list is hidden (the detail screen is open) and plays when it is shown', () => {
    const memory = store();
    const wrap = document.createElement('div');
    document.body.append(wrap);
    const el = document.createElement('oss-list') as OssList;
    el.setAttribute('layout', 'grid');
    Object.assign(el, { memory, spec: widget, now, entries: [] });
    wrap.append(el);
    el.entries = [red()];
    wrap.hidden = true;
    Object.assign(el, { now: later, entries: [red(later)] });
    expect(dying(el)).toEqual([]);
    wrap.hidden = false;
    el.entries = [red(later)];
    expect(dying(el)).toEqual(['w2']);
  });

  it('under reduced motion draws the ghost card straight away: no mark, the dead group still opens, memory moves on', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' || q === '(min-width: 900px)', addEventListener() {}, removeEventListener() {} }));
    const el = list();
    el.entries = [red()];
    Object.assign(el, { now: later, entries: [red(later)] });
    expect(dying(el)).toEqual([]);
    expect(deadBody(el)?.hidden).toBe(false);
    const card = el.shadowRoot?.querySelector('oss-item')?.shadowRoot?.querySelector('a');
    expect(card?.classList.contains('ghost')).toBe(true);
    expect(card?.classList.contains('gutter')).toBe(false);
  });

  it('skips the first-load rise for a card that is dying, so the two never fight', () => {
    const memory = store();
    memory.setItem(seenKey(widget.id), JSON.stringify({ w2: 'urgent', w1: 'soon' }));
    const el = list(memory);
    Object.assign(el, { now: later, entries: [red(later), blue(later)] });
    const items = Array.from(el.shadowRoot?.querySelectorAll('oss-item') ?? []);
    const byId = (id: string) => items.find((i) => i.getAttribute('data-id') === id);
    expect(byId('w2')?.hasAttribute('dying')).toBe(true);
    expect(byId('w2')?.hasAttribute('entering')).toBe(false);
    expect(byId('w1')?.shadowRoot?.querySelector('a')?.classList.contains('enter')).toBe(true);
  });

  it('works in phone rows too', () => {
    const el = list(store(), 'rows');
    el.entries = [red()];
    Object.assign(el, { now: later, entries: [red(later)] });
    expect(dying(el)).toEqual(['w2']);
    const row = el.shadowRoot?.querySelector('oss-item')?.shadowRoot?.querySelector('a');
    expect(row?.classList.contains('row')).toBe(true);
    expect(row?.classList.contains('gutter')).toBe(true);
  });
});

function item(e: Entry, dyingNow: boolean, spec = widget, at: Now = later): OssItem {
  const el = document.createElement('oss-item') as OssItem;
  el.setAttribute('variant', 'card');
  if (dyingNow) el.setAttribute('dying', '');
  Object.assign(el, { spec, now: at, values: e.values, evaluation: e.evaluation });
  document.body.append(el);
  return el;
}

describe('oss-item: the gutter', () => {
  it('a dying dead card plays the gutter: a class on the card, the motif told, and one smoke wisp', () => {
    const el = item(red(later), true);
    const a = el.shadowRoot?.querySelector('a');
    expect(a?.classList.contains('gutter')).toBe(true);
    expect(a?.classList.contains('ghost')).toBe(true);
    expect(el.shadowRoot?.querySelector('oss-decay')?.hasAttribute('gutter')).toBe(true);
    const wisp = el.shadowRoot?.querySelectorAll('.wisp');
    expect(wisp?.length).toBe(1);
    expect(wisp?.[0]?.getAttribute('aria-hidden')).toBe('true');
  });

  it('a card that is not dying, or not dead, plays nothing and has no wisp', () => {
    for (const el of [item(red(later), false), item(blue(later), true)]) {
      expect(el.shadowRoot?.querySelector('a')?.classList.contains('gutter')).toBe(false);
      expect(el.shadowRoot?.querySelector('oss-decay')?.hasAttribute('gutter')).toBe(false);
      expect(el.shadowRoot?.querySelector('.wisp')).toBeNull();
    }
  });

  it('keeps the accessible sentence the same as a still ghost card (decoration only)', () => {
    const still = item(red(later), false).shadowRoot?.querySelector('.said')?.textContent;
    const dyingSaid = item(red(later), true).shadowRoot?.querySelector('.said')?.textContent;
    expect(dyingSaid).toBe(still);
  });

  it('holds on its first frame until the card is on screen, so a death below the fold is not missed', () => {
    const observers: { cb: IntersectionObserverCallback; options?: IntersectionObserverInit; targets: Element[]; off: boolean }[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        o: (typeof observers)[number];
        constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
          this.o = { cb, options, targets: [], off: false };
          observers.push(this.o);
        }
        observe(t: Element) {
          this.o.targets.push(t);
        }
        disconnect() {
          this.o.off = true;
        }
      },
    );
    const el = item(red(later), true);
    const a = el.shadowRoot?.querySelector('a') as HTMLElement;
    const decay = el.shadowRoot?.querySelector('oss-decay');
    expect(a.classList.contains('held')).toBe(true);
    expect(decay?.hasAttribute('held')).toBe(true);
    const [o] = observers;
    expect(o?.targets).toEqual([a]);
    const fire = (ratio: number) =>
      o?.cb([{ isIntersecting: ratio > 0, intersectionRatio: ratio, target: a } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
    fire(0.2);
    expect(a.classList.contains('held')).toBe(true);
    fire(0.8);
    expect(a.classList.contains('held')).toBe(false);
    expect(decay?.hasAttribute('held')).toBe(false);
    expect(o?.off).toBe(true);
  });

  it('plays at once where IntersectionObserver is missing', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const el = item(red(later), true);
    expect(el.shadowRoot?.querySelector('a')?.classList.contains('held')).toBe(false);
    expect(el.shadowRoot?.querySelector('oss-decay')?.hasAttribute('held')).toBe(false);
  });

  it('works for every motif', () => {
    const lapsed = entry(gizmo, 'g9', { name: 'Old gizmo', maker: 'Acme', bought: '2020-01-01' }, later);
    const el = item(lapsed, true, gizmo);
    expect(el.shadowRoot?.querySelector('a')?.classList.contains('gutter')).toBe(true);
    expect(el.shadowRoot?.querySelector('oss-decay')?.getAttribute('motif')).toBe('ghost');
    // Only a candle smokes; the ghost's spirit rises inside its own motif.
    expect(el.shadowRoot?.querySelector('.wisp')).toBeNull();
  });
});

describe('the gutter never dims the words (AA holds on the faded card)', () => {
  const css = ItemClass.styles.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: (sel ?? '').trim(), body: body ?? '' }));
  const keyframes = (name: string) => new RegExp(`@keyframes ${name}\\s*\\{((?:[^{}]*\\{[^{}]*\\})*)[^{}]*\\}`).exec(css)?.[1] ?? '';

  it('animates only the slab, its light, the motif and the wisp, never a colour or opacity on text', () => {
    const gutter = rules.filter((r) => r.sel.includes('.gutter') && /animation\s*:/.test(r.body));
    expect(gutter.length).toBeGreaterThan(0);
    for (const r of gutter) {
      expect(r.sel, r.sel).toMatch(/(::before|::after|oss-decay|\.wisp( path)?|^\.card\.gutter|^\.row\.gutter)$/);
      for (const name of r.body.match(/gutter-[a-z-]+/g) ?? []) {
        const frames = keyframes(name);
        expect(frames, name).not.toMatch(/(^|[\s;{])color\s*:/);
        // Opacity moves only on the motif, the wisp and the light layers, which hold no words.
        if (/opacity/.test(frames)) expect(r.sel, name).toMatch(/(::before|::after|oss-decay|\.wisp( path)?)$/);
      }
    }
  });
});

describe('the motifs at their last breath', () => {
  it('the candle keeps a last flame and an ember only while it gutters', () => {
    expect(motifSvg('candle', 0, 'dead', 'm', true)).toContain('class="last-flame"');
    expect(motifSvg('candle', 0, 'dead', 'm', true)).toContain('class="last-ember"');
    expect(motifSvg('candle', 0, 'dead', 'm')).not.toContain('last-flame');
  });

  it('the ghost lets its spirit rise out of the dotted outline only while it gutters', () => {
    expect(motifSvg('ghost', 0, 'dead', 'm', true)).toContain('class="last-spirit"');
    expect(motifSvg('ghost', 0, 'dead', 'm')).not.toContain('last-spirit');
  });

  it('no living motif gets the extra parts', () => {
    for (const motif of ['candle', 'ghost', 'hourglass'] as const) expect(motifSvg(motif, 0.5, 'urgent', 'm', true)).not.toContain('last-');
  });

  it('oss-decay passes its gutter mark to the motif', () => {
    const d = document.createElement('oss-decay');
    for (const [k, v] of Object.entries({ motif: 'candle', fraction: '0', tone: 'dead', size: 'm', gutter: '' })) d.setAttribute(k, v);
    document.body.append(d);
    expect(d.shadowRoot?.querySelector('.last-flame')).not.toBeNull();
  });
});
