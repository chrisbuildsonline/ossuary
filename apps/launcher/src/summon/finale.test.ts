// @vitest-environment happy-dom
// The finale of the raise: chips for the JSON keys, a frame that grows to fill the screen and settles back (requirement 39).
// The launcher has no node_modules of its own; fast-check is a dev dependency of packages/ossuary-core.
import fc from '../../../../packages/ossuary-core/node_modules/fast-check';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type BoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { stubReducedMotion } from '../../../../packages/ossuary-core/src/ui/effects/stubs.ts';
import { buildSpec } from './build-spec';
import { FINALE_TIMINGS, chipFrom, chipSize, clearOfBox, growKeyframes, keepInside, planChips, startFinale } from './finale';
import { palettes, presets } from './presets';
import { RITUAL_TIMINGS } from './ritual';
import { type SummonPage, renderSummon } from './summon';

function specFor(preset = 0): BoneSpec {
  const p = presets[preset];
  const r = buildSpec({ name: p?.name ?? '', lifespans: p?.lifespans ?? [], motif: 'ghost', palette: palettes[1]?.id ?? 'spectral' });
  if (!r.spec) throw new Error(r.issues.join('; '));
  return r.spec;
}

describe('planChips', () => {
  it('names the JSON keys that build the frame, in the order of the slots they fill', () => {
    expect(planChips(specFor())).toEqual([
      { key: 'name', label: '"name"', slot: 0 },
      { key: 'copy', label: '"copy"', slot: 1 },
      { key: 'lifespans', label: '"lifespans"', slot: 2 },
      { key: 'stages', label: '"stages"', slot: 3 },
      { key: 'theme', label: '"theme"', slot: 4 },
    ]);
  });

  it('gives no chip for a key the spec does not have', () => {
    const bare = structuredClone(specFor());
    delete bare.copy;
    delete bare.theme;
    expect(planChips(bare).map((c) => c.key)).toEqual(['name', 'lifespans', 'stages']);
  });

  it('gives no stages chip when no lifespan has stages', () => {
    const spec = structuredClone(specFor());
    spec.lifespans = spec.lifespans.map((l) => ({ ...l, stages: [] }));
    expect(planChips(spec).map((c) => c.key)).not.toContain('stages');
    expect(planChips(spec).map((c) => c.key)).toContain('lifespans');
  });

  it('has unique keys and slots in rising order for every preset, motif and palette', () => {
    fc.assert(
      fc.property(fc.constantFrom(...presets.keys()), fc.constantFrom('candle', 'ghost', 'hourglass'), fc.constantFrom(...palettes.map((p) => p.id)), (i, motif, palette) => {
        const p = presets[i];
        const r = buildSpec({ name: p?.name ?? '', lifespans: p?.lifespans ?? [], motif: motif as 'candle', palette });
        const plan = planChips(r.spec as BoneSpec);
        expect(new Set(plan.map((c) => c.key)).size).toBe(plan.length);
        const slots = plan.map((c) => c.slot);
        expect(slots).toEqual([...slots].sort((a, b) => a - b));
        for (const s of slots) expect(s).toBeGreaterThanOrEqual(0);
        for (const s of slots) expect(s).toBeLessThanOrEqual(4);
        expect(plan.map((c) => c.label)).toEqual(plan.map((c) => `"${c.key}"`));
      }),
    );
  });
});

describe('chipFrom and chipSize', () => {
  const origin = { x: 700, y: 100, width: 300, height: 500 };

  it('starts every chip inside the JSON panel, at the same point every time', () => {
    for (let i = 0; i < 5; i++) {
      const at = chipFrom(origin, i);
      expect(at.x).toBeGreaterThanOrEqual(origin.x);
      expect(at.x).toBeLessThanOrEqual(origin.x + origin.width);
      expect(at.y).toBeGreaterThanOrEqual(origin.y);
      expect(at.y).toBeLessThanOrEqual(origin.y + origin.height);
      expect(chipFrom(origin, i)).toEqual(at);
    }
  });

  it('estimates a wider box for a longer label, at least 24px tall', () => {
    expect(chipSize('"lifespans"').width).toBeGreaterThan(chipSize('"name"').width);
    expect(chipSize('"name"').height).toBeGreaterThanOrEqual(24);
  });
});

describe('FINALE_TIMINGS', () => {
  it('adds up, with the flight and the frame step, to between 3 and 5 seconds', () => {
    const { fly, frame } = RITUAL_TIMINGS;
    const { grow, hold, settle } = FINALE_TIMINGS;
    const total = fly + frame + grow + hold + settle;
    expect(total).toBeGreaterThanOrEqual(3000);
    expect(total).toBeLessThanOrEqual(5000);
  });

  it('lets the three checks tick while the frame grows and holds', () => {
    expect(3 * RITUAL_TIMINGS.tick).toBeLessThanOrEqual(FINALE_TIMINGS.grow + FINALE_TIMINGS.hold);
  });

  it('grows in 500 ms, holds 1000 ms and settles in 450 ms', () => {
    expect(FINALE_TIMINGS).toEqual({ grow: 500, hold: 1000, settle: 450 });
  });
});

describe('clearOfBox', () => {
  const half = { width: 30, height: 12 };

  it('leaves a point that does not meet the title where it is', () => {
    const bounds = { x: 0, y: 0, width: 300, height: 56 };
    const title = { x: 40, y: 16, width: 90, height: 24 };
    expect(clearOfBox({ x: 200, y: 28 }, half, [title], bounds)).toEqual({ x: 200, y: 28 });
  });

  it('moves a point that meets the title to the right of it when there is room', () => {
    const bounds = { x: 0, y: 0, width: 300, height: 56 };
    const title = { x: 40, y: 16, width: 90, height: 24 };
    expect(clearOfBox({ x: 80, y: 28 }, half, [title], bounds)).toEqual({ x: 164, y: 28 });
  });

  it('moves it to the left when there is no room on the right', () => {
    const bounds = { x: 0, y: 0, width: 200, height: 56 };
    const title = { x: 100, y: 16, width: 90, height: 24 };
    expect(clearOfBox({ x: 150, y: 28 }, half, [title], bounds)).toEqual({ x: 66, y: 28 });
  });

  it('moves it below, then above, when the row is full', () => {
    const wide = { x: 10, y: 10, width: 280, height: 20 };
    expect(clearOfBox({ x: 150, y: 20 }, half, [wide], { x: 0, y: 0, width: 300, height: 120 })).toEqual({ x: 150, y: 46 });
    const low = { x: 10, y: 30, width: 280, height: 20 };
    expect(clearOfBox({ x: 150, y: 40 }, half, [low], { x: 0, y: 0, width: 300, height: 60 })).toEqual({ x: 150, y: 14 });
  });

  it('gives nothing when no spot beside the title fits inside the bounds', () => {
    const bounds = { x: 0, y: 0, width: 200, height: 56 };
    const title = { x: 30, y: 16, width: 150, height: 24 };
    expect(clearOfBox({ x: 100, y: 28 }, half, [title], bounds)).toBeUndefined();
  });

  it('keeps a moved item inside the bounds along the other axis too', () => {
    const bounds = { x: 0, y: 0, width: 300, height: 100 };
    const title = { x: 40, y: 0, width: 90, height: 20 };
    expect(clearOfBox({ x: 80, y: 10 }, { width: 30, height: 30 }, [title], bounds)).toEqual({ x: 164, y: 30 });
  });

  it('never moves anything for a box with no area, as a page with no layout has', () => {
    const none = { x: 0, y: 0, width: 0, height: 0 };
    expect(clearOfBox({ x: 0, y: 0 }, half, [none], { x: 0, y: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('gives a spot inside the bounds that meets no box to avoid, or nothing (fast-check)', () => {
    const touches = (c: { x: number; y: number }, a: { x: number; y: number; width: number; height: number }) =>
      a.width > 0 && a.height > 0 && c.x - half.width < a.x + a.width && c.x + half.width > a.x && c.y - half.height < a.y + a.height && c.y + half.height > a.y;
    const box = fc.record({ x: fc.integer({ min: 0, max: 200 }), y: fc.integer({ min: 0, max: 200 }), width: fc.integer({ min: 0, max: 200 }), height: fc.integer({ min: 0, max: 100 }) });
    fc.assert(
      fc.property(box, fc.array(box, { maxLength: 3 }), fc.nat(1000), fc.nat(1000), (bounds, avoid, px, py) => {
        const center = { x: bounds.x + (px % (bounds.width + 1)), y: bounds.y + (py % (bounds.height + 1)) };
        const found = clearOfBox(center, half, avoid, bounds);
        if (!avoid.some((a) => touches(center, a))) {
          expect(found).toEqual(center);
          return;
        }
        if (found === undefined) return;
        expect(found.x - half.width).toBeGreaterThanOrEqual(bounds.x);
        expect(found.x + half.width).toBeLessThanOrEqual(bounds.x + bounds.width);
        expect(found.y - half.height).toBeGreaterThanOrEqual(bounds.y);
        expect(found.y + half.height).toBeLessThanOrEqual(bounds.y + bounds.height);
        expect(avoid.some((a) => touches(found, a))).toBe(false);
      }),
    );
  });
});

describe('growKeyframes', () => {
  const from = { x: 380, y: 120, width: 400, height: 404 };
  const to = { x: 0, y: 0, width: 1440, height: 900 };

  it('goes from one box to the other in px, with the radius, for top, left, width and height', () => {
    const frames = growKeyframes(from, to, { from: '28px', to: '0px' });
    expect(frames).toEqual([
      { top: '120px', left: '380px', width: '400px', height: '404px', borderRadius: '28px' },
      { top: '0px', left: '0px', width: '1440px', height: '900px', borderRadius: '0px' },
    ]);
  });

  it('reversed, swaps the two ends', () => {
    const [a, b] = growKeyframes(from, to, { from: '28px', to: '0px' });
    expect(growKeyframes(to, from, { from: '0px', to: '28px' })).toEqual([b, a]);
  });
});

describe('keepInside', () => {
  const bounds = { x: 0, y: 0, width: 300, height: 56 };
  const half = { width: 30, height: 12 };

  it('leaves a point that already fits where it is', () => {
    expect(keepInside({ x: 100, y: 28 }, half, bounds)).toEqual({ x: 100, y: 28 });
  });

  it('pulls a point inside the bounds on each axis, so the whole item is inside', () => {
    expect(keepInside({ x: 5, y: 5 }, half, bounds)).toEqual({ x: 30, y: 12 });
    expect(keepInside({ x: 400, y: 90 }, half, bounds)).toEqual({ x: 270, y: 44 });
  });

  it('leaves a point alone on an axis where the item is larger than the bounds, or the bounds have no size', () => {
    expect(keepInside({ x: 5, y: 5 }, { width: 30, height: 40 }, bounds)).toEqual({ x: 30, y: 5 });
    expect(keepInside({ x: 5, y: 5 }, half, { x: 0, y: 0, width: 0, height: 0 })).toEqual({ x: 5, y: 5 });
  });
});

describe('startFinale: grow, hold and settle', () => {
  let root: HTMLElement;
  let page: SummonPage;
  const sleeps: number[] = [];
  const steps: string[] = [];
  const from = { top: 120, left: 380, width: 400, height: 404 };
  const rect = (r: typeof from) => ({ ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height, toJSON: () => ({}) }) as DOMRect;
  type Call = { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn> };
  const calls: Call[] = [];
  const deps = () => ({ sleep: async (ms: number) => void sleeps.push(ms), onStep: (s: string) => void steps.push(s) });
  const frame = () => page.parts.frame;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    page = renderSummon(root, { effects: false });
    stubReducedMotion(false);
    sleeps.length = 0;
    steps.length = 0;
    calls.length = 0;
    frame().getBoundingClientRect = () => rect(from);
    vi.stubGlobal('getComputedStyle', () => ({ borderTopLeftRadius: '28px', getPropertyValue: () => '' }));
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1440, configurable: true });
    Object.defineProperty(document.documentElement, 'clientHeight', { value: 900, configurable: true });
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, keyframes, options) {
      const cancel = vi.fn();
      calls.push({ el: this, keyframes: keyframes as Keyframe[], options: options as KeyframeAnimationOptions, cancel });
      return { finished: Promise.resolve(), cancel } as unknown as Animation;
    });
  });
  afterEach(() => {
    page.stop();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it('marks the frame and the page as grown at once, with a placeholder of the frame size so the panel keeps its height', () => {
    startFinale(page.parts, deps());
    expect(frame().dataset.finale).toBe('grown');
    expect(page.parts.page.dataset.finale).toBe('grown');
    const hole = frame().previousElementSibling as HTMLElement;
    expect(hole.classList.contains('frame-hold')).toBe(true);
    expect(hole.getAttribute('aria-hidden')).toBe('true');
    expect(hole.style.height).toBe('404px');
  });

  it('grows from the frame box to the viewport, holds, settles back, and leaves nothing behind', async () => {
    const styleBefore = frame().getAttribute('style');
    const finale = startFinale(page.parts, deps());
    await finale.settled;
    expect(steps).toEqual(['finale:grow', 'finale:hold', 'finale:settle']);
    expect(sleeps).toEqual([FINALE_TIMINGS.grow, FINALE_TIMINGS.hold, FINALE_TIMINGS.settle]);
    expect(calls.map((c) => c.options.duration)).toEqual([FINALE_TIMINGS.grow, FINALE_TIMINGS.settle]);
    expect(calls.map((c) => c.options.fill)).toEqual(['backwards', 'forwards']);
    expect(calls[0]?.keyframes[0]).toMatchObject({ top: '120px', left: '380px', width: '400px', height: '404px', borderRadius: '28px' });
    expect(calls[0]?.keyframes[1]).toMatchObject({ top: '0px', left: '0px', width: '1440px', height: '900px', borderRadius: '0px' });
    expect(calls[1]?.keyframes[0]).toMatchObject({ top: '0px', width: '1440px' });
    expect(calls[1]?.keyframes[1]).toMatchObject({ top: '120px', left: '380px', width: '400px', height: '404px', borderRadius: '28px' });
    expect(frame().hasAttribute('data-finale')).toBe(false);
    expect(page.parts.page.hasAttribute('data-finale')).toBe(false);
    expect(root.querySelector('.frame-hold')).toBeNull();
    expect(frame().getAttribute('style')).toBe(styleBefore);
    for (const c of calls) expect(c.cancel).toHaveBeenCalled();
  });

  it('still resolves, and still leaves nothing behind, where there is no Web Animations API', async () => {
    (frame() as unknown as { animate: unknown }).animate = undefined;
    await startFinale(page.parts, deps()).settled;
    expect(calls).toHaveLength(0);
    expect(steps).toEqual(['finale:grow', 'finale:hold', 'finale:settle']);
    expect(frame().hasAttribute('data-finale')).toBe(false);
    expect(root.querySelector('.frame-hold')).toBeNull();
  });

  it('moves no focus and changes no role or name', async () => {
    const before = document.activeElement;
    const heading = page.parts.heading.outerHTML;
    await startFinale(page.parts, deps()).settled;
    expect(document.activeElement).toBe(before);
    expect(page.parts.heading.outerHTML).toBe(heading);
  });
});

describe('startFinale: ending the hold early', () => {
  let root: HTMLElement;
  let page: SummonPage;
  const steps: string[] = [];
  let release: () => void = () => {};
  /** The hold waits until the test lets it go; every other part is instant. */
  const gated = (ms: number): Promise<void> => (ms === FINALE_TIMINGS.hold ? new Promise<void>((done) => (release = done)) : Promise.resolve());
  const start = () => startFinale(page.parts, { sleep: gated, onStep: (s) => void steps.push(s) });
  const tick = () => new Promise<void>((done) => setTimeout(done, 0));

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    page = renderSummon(root, { effects: false });
    stubReducedMotion(false);
    steps.length = 0;
    release = () => {};
    page.parts.frame.getBoundingClientRect = () => ({ x: 380, y: 120, left: 380, top: 120, width: 400, height: 404, right: 780, bottom: 524, toJSON: () => ({}) }) as DOMRect;
    vi.stubGlobal('getComputedStyle', () => ({ borderTopLeftRadius: '28px', getPropertyValue: () => '' }));
  });
  afterEach(() => {
    release();
    page.stop();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it('settles at once when Escape is pressed during the hold', async () => {
    const finale = start();
    await vi.waitFor(() => expect(steps).toContain('finale:hold'));
    expect(steps).not.toContain('finale:settle');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await finale.settled;
    expect(steps).toEqual(['finale:grow', 'finale:hold', 'finale:settle']);
    expect(page.parts.frame.hasAttribute('data-finale')).toBe(false);
  });

  it('settles at once when the grown frame is clicked', async () => {
    const finale = start();
    await vi.waitFor(() => expect(steps).toContain('finale:hold'));
    page.parts.frame.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await finale.settled;
    expect(steps).toContain('finale:settle');
  });

  it('settles at once when end() is called, and end() is safe to call twice or late', async () => {
    const finale = start();
    await vi.waitFor(() => expect(steps).toContain('finale:hold'));
    finale.end();
    finale.end();
    await finale.settled;
    expect(steps).toContain('finale:settle');
    expect(() => finale.end()).not.toThrow();
  });

  it('does nothing for another key', async () => {
    const finale = start();
    await vi.waitFor(() => expect(steps).toContain('finale:hold'));
    for (const key of ['Enter', ' ', 'a', 'Tab']) document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    await tick();
    expect(steps).not.toContain('finale:settle');
    release();
    await finale.settled;
    expect(steps).toContain('finale:settle');
  });

  it('removes its key and click listeners however it ends, and moves no focus', async () => {
    const onDocument = vi.spyOn(document, 'removeEventListener');
    const onFrame = vi.spyOn(page.parts.frame, 'removeEventListener');
    const before = document.activeElement;
    const finale = start();
    await vi.waitFor(() => expect(steps).toContain('finale:hold'));
    finale.end();
    await finale.settled;
    expect(onDocument.mock.calls.map((c) => c[0])).toContain('keydown');
    expect(onFrame.mock.calls.map((c) => c[0])).toContain('click');
    expect(document.activeElement).toBe(before);
    // After the end, the same keys and clicks reach nothing.
    steps.length = 0;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    page.parts.frame.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(steps).toEqual([]);
  });
});

describe('summon.css: the grown frame and the checks over it', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'summon.css'), 'utf8');
  /** The declarations of the first rule whose selector is exactly `selector`. */
  const rule = (selector: string): string => {
    const at = css.indexOf(`${selector} {`);
    if (at < 0) throw new Error(`no rule for ${selector}`);
    return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  };
  const zIndex = (body: string): number => Number(/z-index:\s*(\d+)/.exec(body)?.[1]);
  const frame = '.summon-grid .frame[data-finale="grown"]';
  const checks = '.summon-grid[data-finale="grown"] .checks';

  it('makes the grown frame a fixed overlay over the page, with no height of its own', () => {
    const body = rule(frame);
    expect(body).toMatch(/position:\s*fixed/);
    expect(body).toMatch(/inset:\s*0/);
    expect(body).toMatch(/height:\s*auto/);
    expect(body).toMatch(/z-index:\s*\d+/);
  });

  it('draws the checks as one row over the overlay, on a solid slab above the frame', () => {
    const body = rule(checks);
    expect(body).toMatch(/position:\s*fixed/);
    expect(body).toMatch(/display:\s*flex/);
    expect(body).toMatch(/background:\s*var\(--surface\)/);
    expect(zIndex(body)).toBeGreaterThan(zIndex(rule(frame)));
  });

  it('keeps a placeholder of the frame in the panel, with the frame own margin', () => {
    const body = rule('.frame-hold');
    expect(body).toMatch(/flex:\s*none/);
    expect(body).toMatch(/margin-top:\s*var\(--s-4\)/);
  });

  it('uses tokens only, with no hex, rgb or hsl literal, in the finale and chip rules', () => {
    for (const selector of [frame, checks, '.summon-grid[data-finale="grown"] .checks .check', '.frame-hold', '.key-chip']) {
      expect(rule(selector), selector).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
    }
  });

  it('keeps these rules outside the reduced-motion block, which is only for states that move', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).not.toContain('data-finale');
  });

  it('draws a key chip in the caption face, on no pointer, above its box', () => {
    const body = rule('.key-chip');
    expect(body).toMatch(/font:\s*var\(--t-caption\)/);
    expect(body).toMatch(/pointer-events:\s*none/);
  });
});

describe('summon.css: the app in the frame is hidden until it is ready, then shown, and clickable only when it runs', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'summon.css'), 'utf8');
  const rule = (selector: string): string => {
    const at = css.indexOf(`${selector} {`);
    if (at < 0) throw new Error(`no rule for ${selector}`);
    return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  };

  it('draws the loading iframe fully transparent and out of the way of the pointer', () => {
    const body = rule('.frame iframe');
    expect(body).toMatch(/opacity:\s*0\b/);
    expect(body).toMatch(/pointer-events:\s*none/);
  });

  it('shows it when the frame is ready, and gives the pointer back when the app runs', () => {
    expect(rule('.frame[data-app="ready"] iframe')).toMatch(/opacity:\s*1\b/);
    expect(rule('.frame[data-state="running"] iframe')).toMatch(/pointer-events:\s*auto/);
  });

  it('uses tokens only in those rules, outside the reduced-motion block', () => {
    for (const selector of ['.frame iframe', '.frame[data-app="ready"] iframe', '.frame[data-state="running"] iframe']) {
      expect(rule(selector), selector).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
    }
    expect(css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))).not.toContain('data-app');
  });
});
