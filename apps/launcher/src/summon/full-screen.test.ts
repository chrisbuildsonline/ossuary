// @vitest-environment happy-dom
// "Open full screen": a plain link to the raised app, next to "Open in its own tab" (summon-an-app, requirement 42).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubReducedMotion } from '../../../../packages/ossuary-core/src/ui/effects/stubs.ts';
import { buildSpec } from './build-spec';
import { palettes, presets } from './presets';
import { type RitualDeps, runRitual } from './ritual';
import { type SummonPage, renderSummon } from './summon';

let root: HTMLElement;
let page: SummonPage;

const specFor = (preset = 0) => {
  const p = presets[preset];
  const r = buildSpec({ name: p?.name ?? '', lifespans: p?.lifespans ?? [], motif: 'candle', palette: palettes[0]?.id ?? 'ember' });
  if (!r.spec) throw new Error(r.issues.join('; '));
  return r.spec;
};
const deps = (extra: Partial<RitualDeps> = {}): RitualDeps => ({
  now: () => ({ day: '2026-12-01', minuteOfDay: 600 }),
  sleep: async () => {},
  save: vi.fn(() => ({ kept: 'device' as const, replaced: false })),
  loadFrame: async (parts, url) => parts.iframe.setAttribute('src', url),
  ...extra,
});
const link = () => root.querySelector<HTMLAnchorElement>('a.full-screen');

beforeEach(() => {
  root = document.createElement('div');
  document.body.replaceChildren(root);
  page = renderSummon(root, { effects: false });
  stubReducedMotion(false);
});
afterEach(() => {
  page.stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('the "Open full screen" link', () => {
  it('is not shown before a raise, and sits in the actions beside "Open in its own tab"', () => {
    expect(link()).not.toBeNull();
    expect(link()?.hidden).toBe(true);
    expect(link()?.textContent).toBe('Open full screen');
    expect(link()?.parentElement).toBe(page.parts.ownTab.parentElement);
    expect(page.parts.fullScreen).toBe(link());
    const actions = [...(link()?.parentElement?.children ?? [])];
    expect(Math.abs(actions.indexOf(link() as Element) - actions.indexOf(page.parts.ownTab))).toBe(1);
  });

  it('is shown when the app runs, pointing straight at summoned.html for this app, in the same tab', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(link()?.hidden).toBe(false);
    expect(link()?.getAttribute('href')).toBe('summoned.html?app=passport');
    expect(link()?.hasAttribute('target')).toBe(false);
    expect(link()?.hasAttribute('rel')).toBe(false);
    // And the own-tab link is still there with its own behaviour.
    expect(page.parts.ownTab.hidden).toBe(false);
    expect(page.parts.ownTab.getAttribute('target')).toBe('_blank');
  });

  it('follows the app of the latest raise, and hides again while the next raise starts', async () => {
    await runRitual(specFor(0), page.parts, deps());
    const hidden: boolean[] = [];
    await runRitual(specFor(1), page.parts, deps({ onStep: (s) => void (s === 'flying' && hidden.push(link()?.hasAttribute('hidden') ?? false)) }));
    expect(hidden).toEqual([true]);
    expect(link()?.getAttribute('href')).toBe('summoned.html?app=gym-pass');
  });

  it('is not shown when a check fails or the frame cannot be loaded', async () => {
    await runRitual(specFor(), page.parts, deps({ sources: { 'src/engine/x.ts': 'export const pantry = 1;' }, words: ['pantry'] }));
    expect(link()?.hidden).toBe(true);
    await runRitual(specFor(), page.parts, deps({ loadFrame: async () => Promise.reject(new Error('no')) }));
    expect(link()?.hidden).toBe(true);
  });

  it('shows under reduced motion too', async () => {
    stubReducedMotion(true);
    await runRitual(specFor(), page.parts, deps());
    expect(link()?.hidden).toBe(false);
  });

  it('is a quiet link, not a pill, and the page keeps exactly one primary pill', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(link()?.classList.contains('link')).toBe(true);
    expect(link()?.classList.contains('pill')).toBe(false);
    expect(root.querySelectorAll('.pill')).toHaveLength(1);
  });

  it('writes nothing to storage and opens no database when it is shown or followed', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const open = vi.fn();
    vi.stubGlobal('indexedDB', { open });
    // The ritual saves through its own seam (a stub here), so any write below comes from the link.
    await runRitual(specFor(), page.parts, deps());
    const before = setItem.mock.calls.length;
    link()?.addEventListener('click', (event) => event.preventDefault());
    link()?.click();
    expect(setItem.mock.calls.length).toBe(before);
    expect(setItem).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('keeps the form and the JSON panel where they are', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(root.querySelector('#panel-form')).not.toBeNull();
    expect(root.querySelector('#panel-json')).not.toBeNull();
    expect(root.querySelector('form')).not.toBeNull();
  });
});
