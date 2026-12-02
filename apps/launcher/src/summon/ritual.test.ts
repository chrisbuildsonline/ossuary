// @vitest-environment happy-dom
// The ritual: bones fly from the JSON into the frame, three real checks tick in order and the real app loads (task 7.2).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type BoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { svg } from '../../../../packages/ossuary-core/src/ui/elements/base.ts';
import { stubReducedMotion } from '../../../../packages/ossuary-core/src/ui/effects/stubs.ts';
import { glyph, toneGlyph } from '../../../../packages/ossuary-core/src/ui/glyphs.ts';
import words from '../../../../scripts/domain-words.json';
import { buildSpec } from './build-spec';
import { checkEngine } from './checks';
import { coreSources } from './core-sources';
import { FINALE_TIMINGS, chipSize } from './finale';
import { palettes, presets } from './presets';
import { RITUAL_TIMINGS, type RitualDeps, clipToFrame, frameVisibility, planBones, runRitual } from './ritual';
import { type SummonPage, renderSummon } from './summon';

let root: HTMLElement;
let page: SummonPage;

function specFor(preset = 0, name?: string): BoneSpec {
  const p = presets[preset];
  const r = buildSpec({ name: name ?? p?.name ?? '', lifespans: p?.lifespans ?? [], motif: 'ghost', palette: palettes[1]?.id ?? 'spectral' });
  if (!r.spec) throw new Error(r.issues.join('; '));
  return r.spec;
}

const now = { day: '2026-12-01', minuteOfDay: 600 };
const sleeps: number[] = [];
const steps: string[] = [];
/** Every wait is instant and recorded, and the frame is "loaded" by setting its src, as a test has no network. */
function deps(extra: Partial<RitualDeps> = {}): RitualDeps {
  return {
    now: () => now,
    sleep: async (ms) => void sleeps.push(ms),
    save: vi.fn(() => ({ kept: 'device' as const, replaced: false })),
    loadFrame: async (parts, url) => parts.iframe.setAttribute('src', url),
    onStep: (step) => void steps.push(step),
    ...extra,
  };
}

beforeEach(() => {
  root = document.createElement('div');
  document.body.replaceChildren(root);
  page = renderSummon(root, { effects: false });
  sleeps.length = 0;
  steps.length = 0;
  stubReducedMotion(false);
});
afterEach(() => {
  page.stop();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const rows = () => [...page.parts.checks.querySelectorAll<HTMLElement>('li[data-check]')];
/** A row's sentence as a person reads it: the real text of the row, with its final number in it as plain text. */
function sentence(li: Element): string {
  return (li.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('planBones', () => {
  const origin = { x: 700, y: 100, width: 300, height: 500 };
  const targets = [
    { x: 100, y: 20, width: 200, height: 40 },
    { x: 100, y: 80, width: 200, height: 40 },
    { x: 100, y: 140, width: 90, height: 100 },
    { x: 210, y: 140, width: 90, height: 100 },
    { x: 100, y: 260, width: 200, height: 48 },
  ];

  it('sends 12 bones, every slot at least one, each from inside the JSON panel to inside its slot', () => {
    const plan = planBones(origin, targets);
    expect(plan).toHaveLength(12);
    expect(new Set(plan.map((b) => b.slot))).toEqual(new Set([0, 1, 2, 3, 4]));
    for (const b of plan) {
      expect(b.from.x).toBeGreaterThanOrEqual(origin.x);
      expect(b.from.x).toBeLessThanOrEqual(origin.x + origin.width);
      expect(b.from.y).toBeGreaterThanOrEqual(origin.y);
      expect(b.from.y).toBeLessThanOrEqual(origin.y + origin.height);
      const slot = targets[b.slot] as (typeof targets)[number];
      expect(b.to.x).toBeGreaterThanOrEqual(slot.x);
      expect(b.to.x).toBeLessThanOrEqual(slot.x + slot.width);
      expect(b.to.y).toBeGreaterThanOrEqual(slot.y);
      expect(b.to.y).toBeLessThanOrEqual(slot.y + slot.height);
    }
  });

  it('is the same plan every time, so a replay flies the same way', () => {
    expect(planBones(origin, targets)).toEqual(planBones(origin, targets));
  });

  it('fits the whole ritual, with the finale, in 3 to 5 seconds', () => {
    const { fly, frame } = RITUAL_TIMINGS;
    const { grow, hold, settle } = FINALE_TIMINGS;
    expect(fly + frame + grow + hold + settle).toBeGreaterThanOrEqual(3000);
    expect(fly + frame + grow + hold + settle).toBeLessThanOrEqual(5000);
  });
});

describe('clipToFrame', () => {
  it('is the inset of the frame inside the page box, as a CSS inset() string', () => {
    const page = { x: 0, y: 0, width: 1000, height: 800 };
    expect(clipToFrame(page, { x: 380, y: 120, width: 400, height: 300 })).toBe('inset(120px 220px 380px 380px)');
    // The same frame when the page box itself starts somewhere else: both are in the page's coordinates, so only the sizes matter.
    expect(clipToFrame(page, { x: 0, y: 0, width: 1000, height: 800 })).toBe('inset(0px 0px 0px 0px)');
  });

  it('never gives a negative inset, even for a frame that sticks out of the page', () => {
    const clip = clipToFrame({ x: 0, y: 0, width: 300, height: 300 }, { x: -10, y: 280, width: 400, height: 100 });
    expect(clip).toBe('inset(280px 0px 0px 0px)');
    expect(clip).not.toMatch(/-\d/);
  });

  it('lands every planned bone inside the frame it is clipped to', () => {
    const frame = { x: 100, y: 100, width: 300, height: 400 };
    // The slots sit inside the frame with its padding (16px) around them.
    const slots = [
      { x: 116, y: 116, width: 268, height: 56 },
      { x: 116, y: 188, width: 268, height: 72 },
      { x: 116, y: 276, width: 128, height: 100 },
      { x: 256, y: 276, width: 128, height: 100 },
      { x: 116, y: 440, width: 268, height: 52 },
    ];
    for (const b of planBones({ x: 500, y: 100, width: 200, height: 400 }, slots)) {
      expect(b.to.x).toBeGreaterThanOrEqual(frame.x);
      expect(b.to.x).toBeLessThanOrEqual(frame.x + frame.width);
      expect(b.to.y).toBeGreaterThanOrEqual(frame.y);
      expect(b.to.y).toBeLessThanOrEqual(frame.y + frame.height);
    }
  });
});

describe('the ritual: the bones stay inside the frame', () => {
  const clip = () => page.parts.bones.style.getPropertyValue('clip-path');

  it('clips the layer of bones to the frame while they fly, and clears it when they are gone', async () => {
    const at: Record<string, string> = {};
    const d = deps({ onStep: (s) => void (steps.push(s), (at[s] = clip())) });
    await runRitual(specFor(), page.parts, d);
    expect(at.flying).toMatch(/^inset\(/);
    expect(clip()).toBe('');
  });

  it('clears the clip again on a second raise before the new flight sets its own', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(clip()).toBe('');
    const at: string[] = [];
    await runRitual(specFor(1), page.parts, deps({ onStep: (s) => void (s === 'flying' && at.push(clip())) }));
    expect(at).toHaveLength(1);
    expect(at[0]).toMatch(/^inset\(/);
    expect(clip()).toBe('');
  });

  it('sets no clip under reduced motion, where no bone is drawn', async () => {
    const at: string[] = [];
    await runRitual(specFor(), page.parts, deps({ reduced: () => true, onStep: (s) => void (s === 'flying' && at.push(clip())) }));
    expect(at).toEqual(['']);
    expect(page.parts.bones.querySelectorAll('.bone')).toHaveLength(0);
  });

  it('keeps the bones hidden from assistive technology and the flight inside its window', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(page.parts.bones.getAttribute('aria-hidden')).toBe('true');
    const { fly, frame } = RITUAL_TIMINGS;
    const { grow, hold, settle } = FINALE_TIMINGS;
    expect(fly + frame + grow + hold + settle).toBeLessThanOrEqual(5000);
  });
});

describe('the ritual: the order of the steps', () => {
  it('flies, frames, saves, ticks the three checks in order, then starts the app', async () => {
    const d = deps();
    const result = await runRitual(specFor(), page.parts, d);
    expect(result).toMatchObject({ ok: true });
    expect(steps.filter((s) => !s.startsWith('finale:'))).toEqual(['flying', 'framed', 'saved', 'check:valid', 'check:boundary', 'check:engine', 'running']);
    expect(d.save).toHaveBeenCalledTimes(1);
    expect(page.parts.frame.dataset.state).toBe('running');
  });

  it('shows each check as a row with its words and a glyph, ticked only after it passed', async () => {
    const seen: string[][] = [];
    const d = deps({ onStep: (s) => void (steps.push(s), seen.push(rows().map((r) => r.dataset.state ?? ''))) });
    await runRitual(specFor(), page.parts, d);
    // At each check step the checks before it are done and the ones after are still waiting.
    expect(seen[steps.indexOf('check:valid')]).toEqual(['pending', 'pending', 'pending']);
    expect(seen[steps.indexOf('check:boundary')]).toEqual(['ok', 'pending', 'pending']);
    expect(seen[steps.indexOf('check:engine')]).toEqual(['ok', 'ok', 'pending']);
    expect(rows().map((r) => r.dataset.state)).toEqual(['ok', 'ok', 'ok']);
    expect(rows().map((r) => r.dataset.check)).toEqual(['valid', 'boundary', 'engine']);
    for (const r of rows()) expect(r.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('writes the boundary files and the days left into the rows as plain text, with no ticker', async () => {
    const spec = specFor();
    await runRitual(spec, page.parts, deps());
    const [valid, boundary, engine] = rows();
    expect(sentence(valid as HTMLElement)).toBe('The spec is valid');
    const files = Object.keys(coreSources).length;
    expect(sentence(boundary as HTMLElement)).toContain(`The core boundary holds (${files} files checked)`);
    expect(boundary?.querySelector('oss-ticker')).toBeNull();
    expect(sentence(boundary as HTMLElement)).toMatch(/0 core files mention passport/);
    const days = checkEngine(spec, now).count;
    expect(sentence(engine as HTMLElement)).toBe(`The engine counted a first item: Passport: ${days} days left`);
    expect(engine?.querySelector('oss-ticker')).toBeNull();
  });

  it('draws the mention line with a tick only when the count is 0, and a neutral glyph with plain words otherwise', async () => {
    const mark = (li: Element | undefined) => li?.querySelector('.check-sub svg')?.outerHTML;
    const tick = svg(toneGlyph('fresh')).outerHTML;
    const neutral = svg(toneGlyph('steady')).outerHTML;

    await runRitual(specFor(), page.parts, deps());
    let sub = rows()[1]?.querySelector('.check-sub');
    expect(sub?.getAttribute('data-mention')).toBe('clear');
    expect(mark(rows()[1])).toBe(tick);
    // With a count of 0 the row itself is ticked too.
    expect(rows()[1]?.dataset.state).toBe('ok');
    expect(rows()[1]?.querySelector('.mark svg')?.outerHTML).toBe(tick);

    // A core file that does use the word: reported, not a failure, and not a tick anywhere on the row.
    const doctored = { ...coreSources, 'src/ui/a.ts': 'const x = "passport";' };
    const result = await runRitual(specFor(), page.parts, deps({ sources: doctored, words }));
    expect(result.ok).toBe(true);
    sub = rows()[1]?.querySelector('.check-sub');
    expect(sub?.getAttribute('data-mention')).toBe('some');
    expect(sub?.textContent?.trim()).toBe('1 core file mentions passport. Reported, not a failure.');
    expect(mark(rows()[1])).toBe(neutral);
    expect(mark(rows()[1])).not.toBe(svg(glyph('alert')).outerHTML);
    expect(rows()[1]?.dataset.state).toBe('notice');
    expect(rows()[1]?.querySelector('.mark svg')?.outerHTML).toBe(neutral);
    expect(rows()[1]?.querySelector('.mark svg')?.outerHTML).not.toBe(tick);
    expect(sentence(rows()[1] as HTMLElement)).toContain('The core boundary holds');
    // The other two rows are still ticked, and the ritual went on to start the app.
    expect([rows()[0]?.dataset.state, rows()[2]?.dataset.state]).toEqual(['ok', 'ok']);
    expect(page.parts.frame.dataset.state).toBe('running');
  });

  it('says there is nothing to look for when every word of the name is one the skeleton uses', async () => {
    const generic = specFor(0, 'Domain name');
    generic.lifespans[0]!.label = 'Domain name';
    await runRitual(generic, page.parts, deps());
    const sub = rows()[1]?.querySelector('.check-sub');
    expect(sub?.textContent?.trim()).toBe('No distinctive words to look for');
    expect(sub?.getAttribute('data-mention')).toBe('clear');
  });

  it('makes the frame from the spec, applies its palette and writes the app name in the heading', async () => {
    const spec = specFor(1);
    await runRitual(spec, page.parts, deps());
    expect(page.parts.frame.hasAttribute('data-themed')).toBe(true);
    expect(page.parts.frame.dataset.motif).toBe('ghost');
    expect(page.parts.heading.textContent).toBe('Gym pass');
    expect(page.parts.slots.every((s) => s.hasAttribute('data-lit'))).toBe(true);
  });

  it('draws 12 bones that are hidden from assistive technology and takes them away when the frame is built', async () => {
    const atFlying: { count: number; hidden: boolean }[] = [];
    const d = deps({
      onStep: (s) => {
        steps.push(s);
        if (s === 'flying') atFlying.push({ count: page.parts.bones.querySelectorAll('.bone').length, hidden: page.parts.bones.getAttribute('aria-hidden') === 'true' });
      },
    });
    await runRitual(specFor(), page.parts, d);
    expect(atFlying).toEqual([{ count: 12, hidden: true }]);
    expect(page.parts.bones.querySelectorAll('.bone')).toHaveLength(0);
  });

  it('runs the beam while the bones fly and the border light while the frame is built, and ends both', async () => {
    const at: Record<string, { beam: number; light: number }> = {};
    const d = deps({
      onStep: (s) => {
        steps.push(s);
        at[s] = { beam: page.parts.page.querySelectorAll('svg.fx-beam').length, light: page.parts.frame.querySelectorAll('.fx-border-beam').length };
      },
    });
    await runRitual(specFor(), page.parts, d);
    expect(at.flying).toEqual({ beam: 1, light: 0 });
    expect(at.framed).toEqual({ beam: 0, light: 1 });
    expect(at['check:engine']).toEqual({ beam: 0, light: 1 });
    expect(at.running).toEqual({ beam: 0, light: 0 });
    expect(page.parts.page.querySelectorAll('.fx-layer')).toHaveLength(0);
    expect(page.parts.frame.querySelectorAll('.fx-layer')).toHaveLength(0);
  });

  it('takes between 3 and 5 seconds from the start to the running app, on a clock it does not wait on', async () => {
    vi.useFakeTimers();
    try {
      // An animation is over when its delay and duration are.
      vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, _keyframes, options) {
        const o = options as KeyframeAnimationOptions;
        return { finished: new Promise((done) => setTimeout(done, Number(o.delay ?? 0) + Number(o.duration ?? 0))), cancel() {} } as unknown as Animation;
      });
      let done = false;
      const run = runRitual(specFor(), page.parts, {
        now: () => now,
        sources: coreSources,
        save: () => ({ kept: 'device', replaced: false }),
        loadFrame: async (parts, url) => parts.iframe.setAttribute('src', url),
      }).then(() => void (done = true));
      await vi.advanceTimersByTimeAsync(2900);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(2100);
      expect(done).toBe(true);
      await run;
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});

describe('the ritual: the finale', () => {
  /** The hold waits until the test lets it go, so the frame can be looked at while it is grown. Every other wait is instant. */
  function gatedDeps(extra: Partial<RitualDeps> = {}): { d: RitualDeps; release: () => void; at: Record<string, string | undefined>; order: string[] } {
    let release: () => void = () => {};
    const gate = new Promise<void>((done) => (release = done));
    const at: Record<string, string | undefined> = {};
    const order: string[] = [];
    const d = deps({
      sleep: (ms) => (ms === FINALE_TIMINGS.hold ? gate : Promise.resolve()),
      onStep: (s) => {
        steps.push(s);
        order.push(s);
        at[s] = page.parts.frame.dataset.finale;
        if (s === 'check:engine') release();
      },
      loadFrame: async (parts, url) => {
        order.push('load');
        parts.iframe.setAttribute('src', url);
      },
      ...extra,
    });
    return { d, release, at, order };
  }

  it('grows, holds and settles once each, between the frame and the end, and loads the app before the grow', async () => {
    const { d, order } = gatedDeps();
    await runRitual(specFor(), page.parts, d);
    const finale = order.filter((s) => s.startsWith('finale:'));
    expect(finale).toEqual(['finale:grow', 'finale:hold', 'finale:settle']);
    expect(order.indexOf('finale:grow')).toBeGreaterThan(order.indexOf('framed'));
    expect(order.indexOf('saved')).toBeLessThan(order.indexOf('load'));
    expect(order.indexOf('load')).toBeLessThan(order.indexOf('finale:grow'));
    expect(order.indexOf('finale:settle')).toBeLessThan(order.indexOf('running'));
    // The app is loaded once, and never again after the settle.
    expect(order.filter((s) => s === 'load')).toHaveLength(1);
  });

  it('has the real app in the frame when it grows: loaded, shown, still out of reach, with the skeleton behind it', async () => {
    const seen: Record<string, { src: string | null; inert: boolean; app: string | undefined; skeleton: boolean }> = {};
    let release: () => void = () => {};
    const gate = new Promise<void>((done) => (release = done));
    const d = deps({
      sleep: (ms) => (ms === FINALE_TIMINGS.hold ? gate : Promise.resolve()),
      onStep: (s) => {
        steps.push(s);
        if (s === 'check:engine') release();
        seen[s] = {
          src: page.parts.iframe.getAttribute('src'),
          inert: page.parts.iframe.hasAttribute('inert'),
          app: page.parts.frame.dataset.app,
          skeleton: page.parts.frame.contains(page.parts.skeleton),
        };
      },
    });
    await runRitual(specFor(), page.parts, d);
    for (const step of ['finale:grow', 'finale:hold', 'finale:settle'] as const) {
      expect(seen[step], step).toEqual({ src: 'summoned.html?app=passport', inert: true, app: 'ready', skeleton: true });
    }
    // The app is not shown before it has loaded: at `saved` the frame is not ready yet.
    expect(seen.saved?.app).toBeUndefined();
    // Once the app runs it is reachable.
    expect(page.parts.iframe.hasAttribute('inert')).toBe(false);
    expect(page.parts.frame.dataset.state).toBe('running');
  });

  it('waits for the app to be loaded and drawn before the frame grows', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((done) => (release = done));
    const d = deps({
      loadFrame: async (parts, url) => {
        parts.iframe.setAttribute('src', url);
        await gate;
      },
    });
    const run = runRitual(specFor(), page.parts, d);
    await vi.waitFor(() => expect(steps).toContain('saved'));
    await new Promise((done) => setTimeout(done, 25));
    expect(steps).not.toContain('finale:grow');
    expect(steps).not.toContain('check:valid');
    expect(page.parts.frame.dataset.app).toBe('loading');
    release();
    await run;
    expect(steps.indexOf('finale:grow')).toBeGreaterThan(steps.indexOf('saved'));
    expect(page.parts.frame.dataset.app).toBe('ready');
  });

  it('computes the checks before it saves: nothing is saved or loaded when one fails, and the frame is never shown as the app', async () => {
    const load = vi.fn(async () => {});
    const { d } = gatedDeps({ sources: { 'src/engine/x.ts': 'export const pantry = 1;' }, words, loadFrame: load });
    const result = await runRitual(specFor(), page.parts, d);
    expect(result).toMatchObject({ ok: false, failed: 'boundary' });
    expect(d.save).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(steps).not.toContain('saved');
    expect(page.parts.frame.dataset.app).toBeUndefined();
    expect(page.parts.iframe.getAttribute('src')).toBeNull();
  });

  it('draws every row as a pending row at the moment it saves, so no row ticks before the app is up', async () => {
    const states: string[][] = [];
    await runRitual(specFor(), page.parts, deps({ onStep: (s) => void (steps.push(s), s === 'saved' && states.push(rows().map((r) => r.dataset.state ?? ''))) }));
    expect(states).toEqual([['pending', 'pending', 'pending']]);
  });

  it('settles the rows, says so in an error note and starts no finale when the frame cannot be loaded', async () => {
    const result = await runRitual(specFor(), page.parts, deps({ loadFrame: async () => Promise.reject(new Error('no frame')) }));
    expect(result).toMatchObject({ ok: false, failed: 'frame' });
    expect(steps.filter((s) => s.startsWith('finale:'))).toEqual([]);
    expect(rows().map((r) => r.dataset.state)).toEqual(['ok', 'ok', 'ok']);
    expect(page.parts.notes.querySelector('oss-note')?.getAttribute('tone')).toBe('error');
    expect(page.parts.frame.dataset.state).toBe('failed');
    expect(page.parts.frame.dataset.finale).toBeUndefined();
  });

  it('has the frame grown while the checks tick, and nothing grown when the app is saved', async () => {
    const { d, at } = gatedDeps();
    await runRitual(specFor(), page.parts, d);
    expect(at['check:valid']).toBe('grown');
    expect(at['check:engine']).toBe('grown');
    expect(at.saved).toBeUndefined();
    expect(at.running).toBeUndefined();
    expect(page.parts.page.hasAttribute('data-finale')).toBe(false);
    expect(page.parts.frame.parentElement?.querySelector('.frame-hold')).toBeNull();
  });

  it('settles the frame before it returns when a check fails, without waiting for the hold', async () => {
    const { d } = gatedDeps({ sources: { 'src/engine/x.ts': 'export const pantry = 1;' }, words });
    const result = await runRitual(specFor(), page.parts, d);
    expect(result).toMatchObject({ ok: false, failed: 'boundary' });
    expect(steps).toContain('finale:settle');
    expect(page.parts.frame.hasAttribute('data-finale')).toBe(false);
    expect(page.parts.page.hasAttribute('data-finale')).toBe(false);
    expect(page.parts.frame.parentElement?.querySelector('.frame-hold')).toBeNull();
  });

  it('draws no finale under reduced motion: no step, no grown frame and no key listener', async () => {
    stubReducedMotion(true);
    const added = vi.spyOn(document, 'addEventListener');
    const grown: (string | undefined)[] = [];
    await runRitual(specFor(), page.parts, deps({ onStep: (s) => void (steps.push(s), grown.push(page.parts.frame.dataset.finale)) }));
    expect(steps.filter((s) => s.startsWith('finale:'))).toEqual([]);
    expect(grown.every((g) => g === undefined)).toBe(true);
    expect(added.mock.calls.map((c) => c[0])).not.toContain('keydown');
    added.mockRestore();
  });
});

describe('the ritual: the end', () => {
  it('saves the spec, points the frame at summoned.html for this app and moves focus to the heading', async () => {
    const save = vi.fn(() => ({ kept: 'device' as const, replaced: false }));
    const spec = specFor();
    await runRitual(spec, page.parts, deps({ save }));
    expect(save).toHaveBeenCalledWith(spec);
    expect(page.parts.iframe.getAttribute('src')).toBe('summoned.html?app=passport');
    expect(page.parts.iframe.title).toContain('Passport');
    expect(document.activeElement).toBe(page.parts.heading);
    const own = page.parts.ownTab;
    expect(own.hidden).toBe(false);
    expect(own.getAttribute('href')).toBe('summoned.html?app=passport');
    expect(own.getAttribute('target')).toBe('_blank');
    expect(own.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('saves before it loads the frame, so the app finds its spec', async () => {
    const order: string[] = [];
    await runRitual(
      specFor(),
      page.parts,
      deps({
        save: () => (order.push('save'), { kept: 'device', replaced: false }),
        loadFrame: async () => void order.push('load'),
      }),
    );
    expect(order).toEqual(['save', 'load']);
  });

  it('says so in the checks list when it replaced an app saved under the same name', async () => {
    await runRitual(specFor(), page.parts, deps({ save: () => ({ kept: 'device', replaced: true }) }));
    expect(page.parts.checks.textContent).toContain('Replaced the app saved under this name');
    expect(rows()).toHaveLength(3);
  });

  it('says in a note that the app cannot be kept when storage is blocked, and still runs it for this visit', async () => {
    const result = await runRitual(specFor(), page.parts, deps({ save: () => ({ kept: 'memory', replaced: false }) }));
    expect(result.ok).toBe(true);
    expect(page.parts.notes.querySelector('oss-note')?.getAttribute('text')).toMatch(/cannot be kept on this device/);
    expect(page.parts.iframe.getAttribute('src')).toBe('summoned.html?app=passport');
  });

  it('starts again cleanly when it is raised a second time', async () => {
    await runRitual(specFor(), page.parts, deps());
    await runRitual(specFor(1), page.parts, deps());
    expect(rows()).toHaveLength(3);
    expect(page.parts.checks.textContent).not.toContain('Replaced');
    expect(page.parts.iframe.getAttribute('src')).toBe('summoned.html?app=gym-pass');
    expect(page.parts.bones.querySelectorAll('.bone')).toHaveLength(0);
  });
});

describe('the ritual: a check fails', () => {
  it('stops at a boundary that is broken, with the reason in words and a glyph, and starts nothing', async () => {
    const d = deps({ sources: { 'src/engine/x.ts': 'export const pantry = 1;' }, words });
    const result = await runRitual(specFor(), page.parts, d);
    expect(result).toMatchObject({ ok: false, failed: 'boundary' });
    expect(rows().map((r) => r.dataset.state)).toEqual(['ok', 'failed', 'pending']);
    expect(sentence(rows()[1] as HTMLElement)).toMatch(/^The core boundary is broken: .*pantry/);
    expect(rows()[1]?.querySelector('svg')).toBeTruthy();
    expect(sentence(rows()[2] as HTMLElement)).toContain('Not run');
    expect(steps).not.toContain('check:engine');
    expect(steps).not.toContain('saved');
    expect(steps).not.toContain('running');
    expect(d.save).not.toHaveBeenCalled();
    expect(page.parts.iframe.getAttribute('src')).toBeNull();
    expect(page.parts.frame.dataset.state).toBe('failed');
    expect(page.parts.frame.querySelectorAll('.fx-layer')).toHaveLength(0);
  });

  it('stops at a spec that does not validate, before the other two checks', async () => {
    const spec = specFor();
    const broken = { ...spec, lifespans: [{ ...spec.lifespans[0], startField: 'nowhere' }] } as unknown as BoneSpec;
    const result = await runRitual(broken, page.parts, deps());
    expect(result).toMatchObject({ ok: false, failed: 'valid' });
    expect(rows().map((r) => r.dataset.state)).toEqual(['failed', 'pending', 'pending']);
    expect(sentence(rows()[0] as HTMLElement)).toContain('nowhere');
  });

  it('leaves the form editable: the page frees it when the ritual returns', async () => {
    let page2: SummonPage | undefined;
    const raise = vi.fn((spec: BoneSpec, parts: SummonPage['parts']) => runRitual(spec, parts, deps({ sources: { 'src/engine/x.ts': 'pantry' }, words })));
    root.replaceChildren();
    page.stop();
    page2 = renderSummon(root, { effects: false, raise });
    const form = root.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(raise).toHaveBeenCalled());
    await vi.waitFor(() => expect((root.querySelector('fieldset.fields') as HTMLFieldSetElement).disabled).toBe(false));
    expect((root.querySelector('button.pill') as HTMLButtonElement).disabled).toBe(false);
    page = page2;
  });
});

describe('the ritual: reduced motion', () => {
  beforeEach(() => stubReducedMotion(true));

  it('shows the finished frame and the three ticked checks at once, with nothing moving', async () => {
    const d = deps();
    await runRitual(specFor(), page.parts, d);
    expect(sleeps).toEqual([]);
    expect(page.parts.bones.querySelectorAll('.bone')).toHaveLength(0);
    expect(page.parts.page.querySelectorAll('.fx-layer')).toHaveLength(0);
    expect(rows().map((r) => r.dataset.state)).toEqual(['ok', 'ok', 'ok']);
    expect(page.parts.slots.every((s) => s.hasAttribute('data-lit'))).toBe(true);
    expect(page.parts.frame.dataset.state).toBe('running');
    expect(page.parts.iframe.getAttribute('src')).toBe('summoned.html?app=passport');
  });

  it('still lists the steps in order, and a failing check still stops the list', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(steps).toEqual(['flying', 'framed', 'saved', 'check:valid', 'check:boundary', 'check:engine', 'running']);
    expect(page.parts.frame.dataset.app).toBe('ready');
    steps.length = 0;
    const result = await runRitual(specFor(), page.parts, deps({ sources: { 'src/engine/x.ts': 'pantry' }, words }));
    expect(result.ok).toBe(false);
    expect(rows().map((r) => r.dataset.state)).toEqual(['ok', 'failed', 'pending']);
  });
});

describe('frameVisibility', () => {
  it('is the part of the frame inside the viewport, from 0 to 1', () => {
    expect(frameVisibility({ top: 100, height: 400 }, 900)).toBe(1);
    expect(frameVisibility({ top: 700, height: 400 }, 900)).toBe(0.5);
    expect(frameVisibility({ top: -100, height: 400 }, 900)).toBe(0.75);
    expect(frameVisibility({ top: 1000, height: 400 }, 900)).toBe(0);
    expect(frameVisibility({ top: -500, height: 400 }, 900)).toBe(0);
  });

  it('is 0 for a box with no height, as a page with no layout has', () => {
    expect(frameVisibility({ top: 100, height: 0 }, 900)).toBe(0);
    expect(frameVisibility({ top: 100, height: 400 }, 0)).toBe(0);
  });
});

describe('the page opens at the top: the frame scrolls only when it is mostly out of view', () => {
  /** Puts the frame at `top` with `height`, in a window of `viewport` px. */
  function frameAt(top: number, height: number, viewport = 900): ReturnType<typeof vi.fn> {
    const scroll = vi.fn();
    page.parts.frame.scrollIntoView = scroll;
    page.parts.frame.getBoundingClientRect = () => ({ top, height, left: 0, width: 400, bottom: top + height, right: 400, x: 0, y: top, toJSON: () => ({}) });
    vi.stubGlobal('innerHeight', viewport);
    return scroll;
  }

  it('does not scroll a frame that is 60% or more in view', async () => {
    const scroll = frameAt(380, 404);
    await runRitual(specFor(), page.parts, deps());
    expect(scroll).not.toHaveBeenCalled();
  });

  it('scrolls once, smoothly, a frame that is mostly out of view', async () => {
    const scroll = frameAt(800, 400);
    await runRitual(specFor(), page.parts, deps());
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
  });

  it('scrolls at once, not smoothly, under reduced motion', async () => {
    stubReducedMotion(true);
    const scroll = frameAt(800, 400);
    await runRitual(specFor(), page.parts, deps());
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
  });

  it('still scrolls a frame it cannot measure', async () => {
    const scroll = vi.fn();
    page.parts.frame.scrollIntoView = scroll;
    await runRitual(specFor(), page.parts, deps());
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it('moves nothing when the launcher raises the app by itself and the frame is already in view', async () => {
    page.stop();
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    page = renderSummon(root, {
      effects: false,
      initial: { name: 'Fire extinguisher', raise: true },
      isSaved: () => false,
      raise: (spec, parts) => runRitual(spec, parts, deps()),
    });
    const scroll = frameAt(380, 404);
    await vi.waitFor(() => expect(steps).toContain('running'));
    expect(scroll).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });
});

describe('the ritual on desktop', () => {
  /** A desktop window: wide, with or without reduced motion. */
  function desktop(reduced: boolean): void {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduced : query.includes('min-width: 900px'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  }
  /** Records each Web Animation the ritual starts, and finishes it at once. */
  function recordAnimations(): { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] {
    const calls: { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] = [];
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, keyframes, options) {
      calls.push({ el: this, keyframes: keyframes as Keyframe[], options: options as KeyframeAnimationOptions });
      return { finished: Promise.resolve(), cancel() {} } as unknown as Animation;
    });
    return calls;
  }
  afterEach(() => vi.restoreAllMocks());

  it('scrolls the frame into view at a desktop width, smoothly, before the bones fly', async () => {
    desktop(false);
    const scroll = vi.fn();
    page.parts.frame.scrollIntoView = scroll;
    const at: number[] = [];
    await runRitual(specFor(), page.parts, deps({ onStep: (s) => void (s === 'flying' && at.push(scroll.mock.calls.length)) }));
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    expect(at).toEqual([1]);
  });

  it('scrolls at once, not smoothly, under reduced motion, and draws no bones', async () => {
    desktop(true);
    const scroll = vi.fn();
    page.parts.frame.scrollIntoView = scroll;
    const calls = recordAnimations();
    await runRitual(specFor(), page.parts, deps());
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
    expect(calls.filter((c) => c.el.classList.contains('bone'))).toHaveLength(0);
  });

  it('draws bigger bones that scale up as they land and settle back to their size', async () => {
    desktop(false);
    const calls = recordAnimations();
    const sizes: number[] = [];
    await runRitual(
      specFor(),
      page.parts,
      deps({
        onStep: (s) => {
          if (s !== 'flying') return;
          for (const bone of page.parts.bones.querySelectorAll('.bone svg')) sizes.push(Number(bone.getAttribute('width')));
        },
      }),
    );
    expect(sizes).toHaveLength(12);
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(40);
    const flights = calls.filter((c) => c.el.classList.contains('bone'));
    expect(flights).toHaveLength(12);
    const scaleOf = (k: Keyframe) => Number(/scale\(([\d.]+)\)/.exec(String(k.transform ?? ''))?.[1] ?? Number.NaN);
    for (const { keyframes, options } of flights) {
      const scales = keyframes.filter((k) => k.transform !== undefined).map(scaleOf);
      const peak = Math.max(...scales);
      expect(peak).toBeGreaterThanOrEqual(1.25);
      // The peak comes after the start and before the end, and the bone settles back to 1.
      expect(scales.indexOf(peak)).toBeGreaterThan(0);
      expect(scales.at(-1)).toBe(1);
      expect(scales[0]).toBeLessThan(1);
      expect(Number(options.delay ?? 0) + Number(options.duration ?? 0)).toBeLessThanOrEqual(RITUAL_TIMINGS.fly);
    }
    for (const bone of page.parts.bones.querySelectorAll('.bone')) expect(bone.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('the ritual: chips for the JSON keys', () => {
  type Call = { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions };
  /** Records each Web Animation the ritual starts, and finishes it at once. */
  function recordAnimations(): Call[] {
    const calls: Call[] = [];
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, keyframes, options) {
      calls.push({ el: this, keyframes: keyframes as Keyframe[], options: options as KeyframeAnimationOptions });
      return { finished: Promise.resolve(), cancel() {} } as unknown as Animation;
    });
    return calls;
  }
  const rect = (x: number, y: number, width: number, height: number) =>
    ({ x, y, width, height, left: x, top: y, right: x + width, bottom: y + height, toJSON: () => ({}) }) as DOMRect;
  /** A page with a layout: the JSON panel to the right of the frame, and the app's name in the frame's top bar. */
  function layout(): { title: { x: number; y: number; width: number; height: number }; frame: DOMRect } {
    const title = rect(412, 52, 90, 24);
    const frame = rect(340, 20, 340, 500);
    const rects = new Map<Element, DOMRect>([
      [page.parts.page, rect(0, 0, 1000, 800)],
      [page.parts.json, rect(700, 20, 280, 700)],
      [page.parts.frame, frame],
      [page.parts.skeleton.querySelector('.sk-name') as Element, title],
    ]);
    [rect(356, 36, 308, 56), rect(356, 108, 308, 72), rect(356, 196, 148, 100), rect(516, 196, 148, 100), rect(356, 440, 308, 52)].forEach((r, i) => rects.set(page.parts.slots[i] as Element, r));
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return rects.get(this) ?? rect(0, 0, 0, 0);
    });
    return { title, frame };
  }
  /** The box an element is drawn in at the end of a flight: its transform is its top left corner and a scale. */
  function landing(call: Call, size: { width: number; height: number }, at = call.keyframes.length - 1): { x: number; y: number; width: number; height: number } {
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)(?:\s*rotate\(-?[\d.]+deg\))?\s*scale\(([\d.]+)\)/.exec(String(call.keyframes[at]?.transform ?? ''));
    if (!m) throw new Error(`no transform in ${JSON.stringify(call.keyframes[at])}`);
    const scale = Number(m[3]);
    const w = size.width * scale;
    const h = size.height * scale;
    return { x: Number(m[1]) + size.width / 2 - w / 2, y: Number(m[2]) + size.height / 2 - h / 2, width: w, height: h };
  }
  const meets = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
    a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  afterEach(() => vi.restoreAllMocks());

  it('draws one labelled chip for each JSON key that builds the frame, hidden from assistive technology', async () => {
    const seen: { label: string | null; hidden: string | null; role: string | null; tab: string | null }[] = [];
    await runRitual(
      specFor(),
      page.parts,
      deps({
        onStep: (s) => {
          if (s !== 'flying') return;
          for (const chip of page.parts.bones.querySelectorAll('.key-chip'))
            seen.push({ label: chip.textContent, hidden: chip.getAttribute('aria-hidden'), role: chip.getAttribute('role'), tab: chip.getAttribute('tabindex') });
        },
      }),
    );
    expect(seen.map((c) => c.label)).toEqual(['"name"', '"copy"', '"lifespans"', '"stages"', '"theme"']);
    for (const c of seen) expect(c).toMatchObject({ hidden: 'true', role: null, tab: null });
    expect(page.parts.bones.querySelectorAll('.key-chip')).toHaveLength(0);
  });

  it('flies each chip inside the flight window and ends it in the slot its key builds', async () => {
    const calls = recordAnimations();
    const { frame } = layout();
    await runRitual(specFor(), page.parts, deps());
    const chips = calls.filter((c) => c.el.classList.contains('key-chip'));
    expect(chips).toHaveLength(5);
    chips.forEach((call, i) => {
      expect(Number(call.options.delay ?? 0) + Number(call.options.duration ?? 0)).toBeLessThanOrEqual(RITUAL_TIMINGS.fly);
      const box = landing(call, chipSize(call.el.textContent ?? ''));
      const slot = page.parts.slots[i]?.getBoundingClientRect() as DOMRect;
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      // The chip lands on the slot's own row of the frame (the bar chip beside the name, so its centre may sit just outside the slot).
      expect(cy).toBeGreaterThanOrEqual(slot.top - 30);
      expect(cy).toBeLessThanOrEqual(slot.bottom + 30);
      expect(cx).toBeGreaterThanOrEqual(frame.left);
      expect(cx).toBeLessThanOrEqual(frame.right);
    });
  });

  it('draws no chip and no bone over the title text of the app, at any point of a landing, and never outside the frame', async () => {
    const calls = recordAnimations();
    const { title, frame } = layout();
    await runRitual(specFor(), page.parts, deps());
    const items = calls.filter((c) => c.el.classList.contains('key-chip') || c.el.classList.contains('bone'));
    expect(items.length).toBeGreaterThanOrEqual(5 + 10);
    for (const call of items) {
      const isBone = call.el.classList.contains('bone');
      const size = isBone ? { width: 44, height: 44 } : chipSize(call.el.textContent ?? '');
      // The last two keyframes are the landing: the bone at its largest (1.35), then settled.
      for (const at of [call.keyframes.length - 2, call.keyframes.length - 1]) {
        const box = landing(call, size, at);
        expect(meets(box, title), `${call.el.className} ${call.el.textContent} at ${at}`).toBe(false);
        expect(box.x).toBeGreaterThanOrEqual(frame.left);
        expect(box.x + box.width).toBeLessThanOrEqual(frame.right);
        expect(box.y).toBeGreaterThanOrEqual(frame.top);
        expect(box.y + box.height).toBeLessThanOrEqual(frame.bottom);
      }
    }
  });

  it('draws no chip under reduced motion', async () => {
    stubReducedMotion(true);
    const seen: number[] = [];
    await runRitual(specFor(), page.parts, deps({ onStep: (s) => void (s === 'flying' && seen.push(page.parts.bones.querySelectorAll('.key-chip').length)) }));
    expect(seen).toEqual([0]);
  });

  it('takes the chips away with the bones when the frame is built', async () => {
    const at: Record<string, number> = {};
    await runRitual(specFor(), page.parts, deps({ onStep: (s) => void (at[s] = page.parts.bones.querySelectorAll('.key-chip').length) }));
    expect(at.flying).toBe(5);
    expect(at.framed).toBe(0);
  });
});

describe('the check rows carry their numbers in text', () => {
  /** What `textContent` and `innerText` give for a row: the light DOM only, never the ticker's shadow root. */
  const text = (li: Element | undefined): string => (li?.textContent ?? '').replace(/\s+/g, ' ').trim();

  it('reads the whole sentence with its final number, once, from real text in the row', async () => {
    const spec = specFor();
    await runRitual(spec, page.parts, deps());
    const files = Object.keys(coreSources).length;
    const days = checkEngine(spec, now).count;
    const [, boundary, engine] = rows();
    expect(text(boundary)).toContain(`The core boundary holds (${files} files checked)`);
    expect(text(boundary)).not.toContain('( files');
    expect(text(boundary).split(`(${files} files`)).toHaveLength(2);
    expect(text(engine)).toBe(`The engine counted a first item: Passport: ${days} days left`);
    expect(text(engine)).not.toContain(': days left');
  });

  it('has no ticker and no hidden copy of the number in a row: the number is read once, from the row text', async () => {
    const spec = specFor();
    await runRitual(spec, page.parts, deps());
    const files = Object.keys(coreSources).length;
    const days = checkEngine(spec, now).count;
    const [, boundary, engine] = rows();
    for (const [li, value] of [[boundary, files], [engine, days]] as const) {
      expect(li?.querySelector('oss-ticker')).toBeNull();
      expect(li?.querySelector('.sr-only')).toBeNull();
      expect(text(li).split(String(value)).length - 1).toBe(1);
    }
  });

  it('does the same under reduced motion, where the number is final at once', async () => {
    stubReducedMotion(true);
    const spec = specFor();
    await runRitual(spec, page.parts, deps());
    const days = checkEngine(spec, now).count;
    expect(text(rows()[2])).toBe(`The engine counted a first item: Passport: ${days} days left`);
    expect(rows()[2]?.querySelector('oss-ticker')).toBeNull();
  });

  it('shows "Checking..." with the open ring until a row is final, and never a partial count', async () => {
    const spec = specFor();
    const files = Object.keys(coreSources).length;
    const days = checkEngine(spec, now).count;
    const title = ['The spec is valid', 'The core boundary holds', 'The engine counted a first item'];
    const final = [/^The spec is valid$/, new RegExp(`^The core boundary holds \\(${files} files checked\\)`), new RegExp(`^The engine counted a first item: Passport: ${days} days left$`)];
    const samples: string[][] = [];
    const snap = (): void => void samples.push(rows().map((r) => sentence(r)));
    await runRitual(spec, page.parts, deps({ onStep: (s) => void (steps.push(s), snap()) }));
    snap();
    expect(samples.some((s) => s.length === 3)).toBe(true);
    for (const sample of samples.filter((s) => s.length === 3)) {
      sample.forEach((text, i) => {
        // Either the neutral line, with no digit at all, or the whole final sentence.
        const pending = text.replace(/\s/g, '') === `${title[i]}Checking...`.replace(/\s/g, '');
        expect(pending || (final[i] as RegExp).test(text), `row ${i}: ${text}`).toBe(true);
        if (pending) expect(text).not.toMatch(/\d/);
      });
    }
    // The first sample with rows is before any check has run: all three say so.
    expect(samples.find((s) => s.length === 3)?.every((t) => t.endsWith('Checking...'))).toBe(true);
    // The last is final: no row says it any more.
    expect(samples.at(-1)?.some((t) => t.includes('Checking...'))).toBe(false);
  });

  it('draws the open ring on a row that is still being checked, then its own mark when it settles', async () => {
    const ring = svg(toneGlyph('steady')).outerHTML;
    const tick = svg(toneGlyph('fresh')).outerHTML;
    const marks: string[][] = [];
    await runRitual(specFor(), page.parts, deps({ onStep: (s) => void (steps.push(s), marks.push(rows().map((r) => r.querySelector('.mark svg')?.outerHTML ?? ''))) }));
    const first = marks.find((m) => m.length === 3);
    expect(first).toEqual([ring, ring, ring]);
    expect(rows().map((r) => r.querySelector('.mark svg')?.outerHTML)).toEqual([tick, tick, tick]);
  });

  it('leaves a failed check as its one sentence, with no number and no ticker', async () => {
    const spec = specFor();
    const broken = { ...spec, lifespans: [{ ...spec.lifespans[0], startField: 'nowhere' }] } as unknown as BoneSpec;
    await runRitual(broken, page.parts, deps());
    expect(rows()[0]?.querySelector('oss-ticker')).toBeNull();
    expect(rows()[0]?.querySelector('.sr-only')).toBeNull();
    expect(text(rows()[0])).toContain('nowhere');
  });
});

describe('the checks list', () => {
  it('is a named list that is also a polite live region, and the rows are list items', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(page.parts.checks.tagName).toBe('OL');
    // role="status" on an <ol> would take away its list role (axe: listitem), so the live region is aria-live instead.
    expect(page.parts.checks.hasAttribute('role')).toBe(false);
    expect(page.parts.checks.getAttribute('aria-live')).toBe('polite');
    expect(page.parts.checks.getAttribute('aria-label')).toBeTruthy();
    expect(page.parts.checks.querySelectorAll(':scope > li').length).toBeGreaterThanOrEqual(3);
  });
});
