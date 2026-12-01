// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Speck, MAX_SPECKS, seedDust, startDust as rawStartDust, stepDust } from './dust';
import { stubReducedMotion } from './stubs';

/** Every dust a test starts is stopped after it, so no listener leaks into the next test. */
const running: { stop(): void }[] = [];
const startDust: typeof rawStartDust = (el, options) => {
  const fx = rawStartDust(el, options);
  running.push(fx);
  return fx;
};

afterEach(() => {
  for (const fx of running.splice(0)) fx.stop();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  delete document.documentElement.dataset.mode;
});

/** A small seeded random source, so every run is the same. */
const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe('seedDust', () => {
  it('never returns more than 60 specks, whatever is asked', () => {
    fc.assert(
      fc.property(fc.integer({ min: -10, max: 100000 }), (n) => {
        const specks = seedDust(n, mulberry(1), 400, 300);
        expect(specks.length).toBeLessThanOrEqual(MAX_SPECKS);
        expect(specks.length).toBe(Math.min(MAX_SPECKS, Math.max(0, n)));
      }),
    );
    expect(MAX_SPECKS).toBe(60);
    expect(seedDust(Number.NaN, mulberry(1), 10, 10)).toEqual([]);
  });

  it('is deterministic for a random source and differs for another', () => {
    expect(seedDust(40, mulberry(7), 400, 300)).toEqual(seedDust(40, mulberry(7), 400, 300));
    expect(seedDust(40, mulberry(7), 400, 300)).not.toEqual(seedDust(40, mulberry(8), 400, 300));
  });

  it('makes small, slow, faint specks that start invisible inside the canvas', () => {
    for (const s of seedDust(60, mulberry(3), 400, 300)) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(400);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(300);
      expect([0.4, 1.4]).toContain(s.size);
      expect(s.alpha).toBe(0);
      expect(s.targetAlpha).toBeGreaterThanOrEqual(0.1);
      expect(s.targetAlpha).toBeLessThanOrEqual(0.35);
      expect(Math.abs(s.dx)).toBeLessThanOrEqual(0.05);
      expect(Math.abs(s.dy)).toBeLessThanOrEqual(0.05);
      expect(s.magnetism).toBeGreaterThanOrEqual(0.1);
      expect(s.magnetism).toBeLessThan(4.1);
      expect([0, 1]).toContain(s.tint);
    }
  });
});

describe('stepDust', () => {
  const frame = { w: 400, h: 300, pointer: { x: 0, y: 0 } };

  it('stays in bounds, keeps alpha at 0.35 or less and keeps the count, for many frames', () => {
    const rng = mulberry(11);
    let specks = seedDust(60, rng, frame.w, frame.h);
    const violations: string[] = [];
    for (let i = 0; i < 3000; i++) {
      specks = stepDust(specks, { ...frame, pointer: { x: (i % 200) - 100, y: 50 - (i % 100) }, rng });
      if (specks.length !== 60) violations.push(`frame ${i}: ${specks.length} specks`);
      for (const s of specks) {
        const inside = s.x >= -s.size && s.x <= frame.w + s.size && s.y >= -s.size && s.y <= frame.h + s.size;
        if (!inside || s.alpha < 0 || s.alpha > 0.35) violations.push(`frame ${i}: ${JSON.stringify(s)}`);
      }
    }
    expect(violations.slice(0, 3)).toEqual([]);
  });

  it('is deterministic and does not change its input', () => {
    const start = seedDust(20, mulberry(5), frame.w, frame.h);
    const before = structuredClone(start);
    const a = stepDust(start, { ...frame, rng: mulberry(9) });
    const b = stepDust(start, { ...frame, rng: mulberry(9) });
    expect(a).toEqual(b);
    expect(start).toEqual(before);
  });

  it('fades a speck in by 0.02 a frame up to its target, and moves it by dx and dy', () => {
    const speck: Speck = { x: 200, y: 150, translateX: 0, translateY: 0, size: 1.4, alpha: 0, targetAlpha: 0.2, dx: 0.04, dy: -0.03, magnetism: 1, tint: 0 };
    const [one] = stepDust([speck], { ...frame, rng: mulberry(1) });
    expect(one?.alpha).toBeCloseTo(0.02, 10);
    expect(one?.x).toBeCloseTo(200.04, 10);
    expect(one?.y).toBeCloseTo(149.97, 10);
    let next: Speck[] = [speck];
    for (let i = 0; i < 30; i++) next = stepDust(next, { ...frame, rng: mulberry(1) });
    expect(next[0]?.alpha).toBe(0.2);
  });

  it('fades a speck near an edge in proportion to its distance, from 20px down to 0', () => {
    const speck: Speck = { x: 10, y: 150, translateX: 0, translateY: 0, size: 0.4, alpha: 0.2, targetAlpha: 0.2, dx: 0, dy: 0, magnetism: 1, tint: 0 };
    const [near] = stepDust([speck], { ...frame, rng: mulberry(1) });
    // The nearest edge is 10 - 0.4 = 9.6px away: 9.6 / 20 of the target.
    expect(near?.alpha).toBeCloseTo(0.2 * (9.6 / 20), 10);
  });

  it('eases a speck toward the pointer by (pointer / (50 / magnetism) - translate) / 50', () => {
    const speck: Speck = { x: 200, y: 150, translateX: 0, translateY: 0, size: 1.4, alpha: 0.2, targetAlpha: 0.2, dx: 0, dy: 0, magnetism: 2, tint: 0 };
    const [moved] = stepDust([speck], { ...frame, pointer: { x: 100, y: -50 }, rng: mulberry(1) });
    expect(moved?.translateX).toBeCloseTo((100 / (50 / 2) - 0) / 50, 10);
    expect(moved?.translateY).toBeCloseTo((-50 / (50 / 2) - 0) / 50, 10);
  });

  it('respawns a speck that leaves the canvas, invisible and inside it', () => {
    const gone: Speck = { x: 399.9, y: 150, translateX: 0, translateY: 0, size: 1.4, alpha: 0.2, targetAlpha: 0.2, dx: 5, dy: 0, magnetism: 1, tint: 0 };
    const [back] = stepDust([gone], { ...frame, rng: mulberry(2) });
    expect(back?.x).toBeGreaterThanOrEqual(0);
    expect(back?.x).toBeLessThanOrEqual(400);
    expect(back?.alpha).toBe(0);
    expect(back?.dx).not.toBe(5);
  });
});

/** A fake canvas context that records what is drawn. */
function fakeContext() {
  const drawn: { alpha: number }[] = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    scale: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(() => void drawn.push({ alpha: ctx.globalAlpha })),
    fill: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ctx) as never);
  return { ctx, drawn };
}

function frames() {
  const queue = new Map<number, FrameRequestCallback>();
  let next = 1;
  const request = vi.fn((cb: FrameRequestCallback) => {
    queue.set(next, cb);
    return next++;
  });
  const cancel = vi.fn((id: number) => void queue.delete(id));
  vi.stubGlobal('requestAnimationFrame', request);
  vi.stubGlobal('cancelAnimationFrame', cancel);
  return {
    request,
    cancel,
    pending: () => queue.size,
    step() {
      const batch = [...queue.values()];
      queue.clear();
      for (const cb of batch) cb(0);
    },
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const host = () => {
  const el = document.createElement('div');
  el.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, toJSON: () => ({}) }) as DOMRect;
  document.body.append(el);
  return el;
};
const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  Object.defineProperty(document, 'hidden', { value: state === 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('startDust', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setVisibility('visible');
  });

  it('adds one aria-hidden canvas that takes no pointer events, sized to its parent with the pixel ratio', () => {
    stubReducedMotion(false);
    vi.stubGlobal('devicePixelRatio', 2);
    fakeContext();
    frames();
    const el = host();
    startDust(el, { rng: mulberry(1) });
    const canvas = el.querySelector('canvas') as HTMLCanvasElement;
    expect(el.querySelectorAll('canvas')).toHaveLength(1);
    expect(canvas.getAttribute('aria-hidden')).toBe('true');
    expect(canvas.className).toContain('fx-dust');
    expect(canvas.hasAttribute('tabindex')).toBe(false);
    expect(canvas.hasAttribute('role')).toBe(false);
    expect(canvas.width).toBe(600);
    expect(canvas.height).toBe(450);
    // The canvas sits behind the host's content, which stays on top.
    expect(el.hasAttribute('data-dust')).toBe(true);
    expect(effectsCssText()).toMatch(/\.fx-dust\s*\{[^}]*z-index:\s*-1/);
    expect(effectsCssText()).toMatch(/\.fx-dust\s*\{[^}]*pointer-events:\s*none/);
  });

  it('draws at most 60 specks a frame, none brighter than 0.35', () => {
    stubReducedMotion(false);
    const { drawn } = fakeContext();
    const clock = frames();
    startDust(host(), { count: 500, rng: mulberry(1) });
    for (let i = 0; i < 40; i++) clock.step();
    expect(drawn.length).toBe(60 * 40);
    expect(Math.max(...drawn.map((d) => d.alpha))).toBeLessThanOrEqual(0.35);
  });

  it('pauses while the tab is hidden and resumes when it is visible', () => {
    stubReducedMotion(false);
    fakeContext();
    const clock = frames();
    startDust(host(), { rng: mulberry(1) });
    expect(clock.pending()).toBe(1);
    setVisibility('hidden');
    expect(clock.pending()).toBe(0);
    expect(clock.cancel).toHaveBeenCalled();
    setVisibility('visible');
    expect(clock.pending()).toBe(1);
  });

  it('draws nothing under reduced motion: no canvas, no frame', () => {
    stubReducedMotion(true);
    fakeContext();
    const clock = frames();
    const el = host();
    const fx = startDust(el, { rng: mulberry(1) });
    expect(el.querySelector('canvas')).toBeNull();
    expect(clock.request).not.toHaveBeenCalled();
    expect(() => fx.stop()).not.toThrow();
  });

  it('starts no canvas in light, removes it when the mode turns light and makes it again in the crypt', async () => {
    stubReducedMotion(false);
    fakeContext();
    const clock = frames();
    const el = host();
    document.documentElement.dataset.mode = 'light';
    const fx = startDust(el, { rng: mulberry(1) });
    expect(el.querySelector('canvas')).toBeNull();
    expect(clock.request).not.toHaveBeenCalled();
    document.documentElement.dataset.mode = 'crypt';
    await settle();
    expect(el.querySelectorAll('canvas')).toHaveLength(1);
    expect(clock.pending()).toBe(1);
    document.documentElement.dataset.mode = 'light';
    await settle();
    expect(el.querySelector('canvas')).toBeNull();
    expect(clock.pending()).toBe(0);
    document.documentElement.dataset.mode = 'crypt';
    await settle();
    expect(el.querySelectorAll('canvas')).toHaveLength(1);
    fx.stop();
  });

  it('stop() cancels the frame and removes the canvas and every listener, and is safe twice', async () => {
    stubReducedMotion(false);
    fakeContext();
    const clock = frames();
    const el = host();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect = disconnect;
      },
    );
    const fx = startDust(el, { rng: mulberry(1) });
    fx.stop();
    expect(el.querySelector('canvas')).toBeNull();
    expect(el.hasAttribute('data-dust')).toBe(false);
    expect(clock.pending()).toBe(0);
    expect(disconnect).toHaveBeenCalled();
    // Nothing comes back after stop: not on visibility, not on a mode change.
    setVisibility('hidden');
    setVisibility('visible');
    document.documentElement.dataset.mode = 'light';
    await settle();
    document.documentElement.dataset.mode = 'crypt';
    await settle();
    expect(el.querySelector('canvas')).toBeNull();
    expect(clock.pending()).toBe(0);
    expect(() => fx.stop()).not.toThrow();
  });
});

function effectsCssText(): string {
  return readFileSync(join(import.meta.dirname, 'effects.css'), 'utf8');
}
