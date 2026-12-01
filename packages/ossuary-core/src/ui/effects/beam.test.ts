// @vitest-environment happy-dom
import { type Mock, afterEach, describe, expect, it, vi } from 'vitest';
import { type Box, beamPath, createBeam } from './beam';
import { stubReducedMotion } from './stubs';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height });

describe('beamPath', () => {
  it('auto: a box below runs from the bottom edge of the first to the top edge of the second', () => {
    const p = beamPath(box(100, 0, 100, 40), box(100, 200, 100, 60), { curvature: 0, anchor: 'auto' });
    expect(p.start).toEqual({ x: 150, y: 40 });
    expect(p.end).toEqual({ x: 150, y: 200 });
    expect(p.axis).toBe('vertical');
  });

  it('auto: a box above runs from the top edge to the bottom edge', () => {
    const p = beamPath(box(0, 300, 80, 40), box(0, 0, 80, 100), { curvature: 0, anchor: 'auto' });
    expect(p.start).toEqual({ x: 40, y: 300 });
    expect(p.end).toEqual({ x: 40, y: 100 });
    expect(p.axis).toBe('vertical');
  });

  it('auto: a box to the right runs from the right edge to the left edge, and to the left the other way', () => {
    const right = beamPath(box(0, 0, 100, 50), box(300, 0, 100, 50), { curvature: 0, anchor: 'auto' });
    expect(right.start).toEqual({ x: 100, y: 25 });
    expect(right.end).toEqual({ x: 300, y: 25 });
    expect(right.axis).toBe('horizontal');
    const left = beamPath(box(300, 0, 100, 50), box(0, 0, 100, 50), { curvature: 0, anchor: 'auto' });
    expect(left.start).toEqual({ x: 300, y: 25 });
    expect(left.end).toEqual({ x: 100, y: 25 });
  });

  it('auto: the axis with the larger gap wins, and boxes that overlap fall back to their centres', () => {
    const diagonal = beamPath(box(0, 0, 50, 50), box(400, 100, 50, 50), { curvature: 0, anchor: 'auto' });
    expect(diagonal.axis).toBe('horizontal');
    const overlap = beamPath(box(0, 0, 100, 100), box(50, 50, 100, 100), { curvature: 0, anchor: 'auto' });
    expect(overlap.start).toEqual({ x: 50, y: 50 });
    expect(overlap.end).toEqual({ x: 100, y: 100 });
  });

  it('center anchors on the centres, as Magic UI does', () => {
    const p = beamPath(box(0, 0, 100, 40), box(200, 100, 100, 40), { curvature: 0, anchor: 'center' });
    expect(p.start).toEqual({ x: 50, y: 20 });
    expect(p.end).toEqual({ x: 250, y: 120 });
  });

  it('a straight beam (no curvature) is a line: the control point is the middle, the length the distance', () => {
    const p = beamPath(box(0, 0, 100, 50), box(300, 0, 100, 50), { curvature: 0, anchor: 'auto' });
    expect(p.d).toBe('M 100,25 Q 200,25 300,25');
    expect(p.length).toBeCloseTo(200, 5);
  });

  it('a curved beam bows by half its curvature off the middle (up for a level run) and is longer than the line', () => {
    const p = beamPath(box(0, 0, 100, 50), box(300, 0, 100, 50), { curvature: 40, anchor: 'auto' });
    expect(p.d).toBe('M 100,25 Q 200,-15 300,25');
    expect(p.length).toBeGreaterThan(200);
    expect(p.length).toBeLessThan(200 + 2 * 40);
  });

  it('a vertical curve bows to the left', () => {
    const p = beamPath(box(100, 0, 100, 40), box(100, 200, 100, 60), { curvature: 40, anchor: 'auto' });
    expect(p.d).toBe('M 150,40 Q 110,120 150,200');
  });

  it('keeps both end points on the edges of the boxes and honours offsets', () => {
    const a = box(10, 10, 100, 40);
    const b = box(10, 250, 100, 40);
    const p = beamPath(a, b, { curvature: 20, anchor: 'auto', startOffset: { x: -30, y: 0 }, endOffset: { x: 0, y: 4 } });
    expect(p.start).toEqual({ x: 30, y: 50 });
    expect(p.end).toEqual({ x: 60, y: 254 });
    const plain = beamPath(a, b, { curvature: 20, anchor: 'auto' });
    expect(plain.start.y).toBe(a.y + a.height);
    expect(plain.end.y).toBe(b.y);
  });

  it('is deterministic', () => {
    const args = [box(0, 0, 10, 10), box(100, 100, 10, 10), { curvature: 33, anchor: 'auto' }] as const;
    expect(beamPath(...args)).toEqual(beamPath(...args));
  });
});

/** Fake layout: each element answers getBoundingClientRect from a mutable table. */
function scene() {
  const rects = new Map<Element, DOMRect>();
  const place = (el: Element, x: number, y: number, w: number, h: number) =>
    rects.set(el, { x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON: () => ({}) } as DOMRect);
  const container = document.createElement('div');
  const from = document.createElement('div');
  const to = document.createElement('div');
  container.append(from, to);
  document.body.append(container);
  for (const el of [container, from, to]) el.getBoundingClientRect = () => rects.get(el) as DOMRect;
  place(container, 0, 0, 600, 400);
  place(from, 0, 0, 100, 50);
  place(to, 400, 0, 100, 50);
  return { container, from, to, place };
}

type Watcher = { observed: Element[]; disconnect: Mock<() => void>; fire: () => void };
function stubResizeObserver() {
  const made: Watcher[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      watcher: Watcher;
      constructor(cb: () => void) {
        this.watcher = { observed: [], disconnect: vi.fn<() => void>(), fire: () => cb() };
        made.push(this.watcher);
      }
      observe(el: Element) {
        this.watcher.observed.push(el);
      }
      disconnect() {
        this.watcher.disconnect();
      }
    },
  );
  return made;
}

describe('createBeam', () => {
  it('inserts one aria-hidden svg the size of the container with a base path and a pulse', () => {
    stubReducedMotion(false);
    const s = scene();
    const beam = createBeam({ container: s.container, from: s.from, to: s.to, curvature: 0 });
    const svg = s.container.querySelector('svg') as SVGSVGElement;
    expect(s.container.querySelectorAll('svg')).toHaveLength(1);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('focusable')).toBe('false');
    expect(svg.getAttribute('viewBox')).toBe('0 0 600 400');
    const paths = svg.querySelectorAll('path');
    expect(paths).toHaveLength(2);
    expect(paths[0]?.getAttribute('d')).toBe('M 100,25 Q 250,25 400,25');
    expect(paths[1]?.getAttribute('d')).toBe('M 100,25 Q 250,25 400,25');
    const gradient = svg.querySelector('.fx-beam-gradient') as SVGLinearGradientElement;
    expect(gradient.getAttribute('gradientUnits')).toBe('userSpaceOnUse');
    expect(paths[1]?.getAttribute('stroke')).toBe(`url(#${gradient.getAttribute('id')})`);
    expect(gradient.querySelectorAll('stop')).toHaveLength(4);
    const animated = [...gradient.querySelectorAll('animate')].map((a) => [a.getAttribute('attributeName'), a.getAttribute('values')]);
    expect(animated).toEqual([
      ['x1', '10%;110%'],
      ['x2', '0%;100%'],
    ]);
    expect(gradient.querySelector('animate')?.getAttribute('repeatCount')).toBe('indefinite');
    beam.stop();
  });

  it('swaps the pulse direction with reverse and moves it along y for a vertical beam', () => {
    stubReducedMotion(false);
    const s = scene();
    s.place(s.to, 0, 300, 100, 50);
    createBeam({ container: s.container, from: s.from, to: s.to, reverse: true });
    const names = [...s.container.querySelectorAll('animate')].map((a) => [a.getAttribute('attributeName'), a.getAttribute('values')]);
    expect(names).toEqual([
      ['y1', '90%;-10%'],
      ['y2', '100%;0%'],
    ]);
  });

  it('refresh() recomputes the path from the current boxes', () => {
    stubReducedMotion(false);
    const s = scene();
    const beam = createBeam({ container: s.container, from: s.from, to: s.to, curvature: 0 });
    s.place(s.to, 400, 100, 100, 50);
    beam.refresh();
    expect(s.container.querySelector('path')?.getAttribute('d')).toBe('M 100,25 Q 250,75 400,125');
    beam.stop();
  });

  it('measures the elements relative to the container', () => {
    stubReducedMotion(false);
    const s = scene();
    s.place(s.container, 50, 20, 600, 400);
    s.place(s.from, 50, 20, 100, 50);
    s.place(s.to, 450, 20, 100, 50);
    createBeam({ container: s.container, from: s.from, to: s.to, curvature: 0 });
    expect(s.container.querySelector('path')?.getAttribute('d')).toBe('M 100,25 Q 250,25 400,25');
  });

  it('recomputes when the container or either element is resized, and when the window is', () => {
    stubReducedMotion(false);
    const watchers = stubResizeObserver();
    const s = scene();
    const beam = createBeam({ container: s.container, from: s.from, to: s.to, curvature: 0 });
    const watcher = watchers[0] as Watcher;
    expect(watcher.observed).toEqual(expect.arrayContaining([s.container, s.from, s.to]));
    const d = () => s.container.querySelector('path')?.getAttribute('d');
    expect(d()).toBe('M 100,25 Q 250,25 400,25');
    s.place(s.to, 300, 0, 100, 50);
    watcher.fire();
    expect(d()).toBe('M 100,25 Q 200,25 300,25');
    s.place(s.to, 200, 0, 100, 50);
    window.dispatchEvent(new Event('resize'));
    expect(d()).toBe('M 100,25 Q 150,25 200,25');
    beam.stop();
  });

  it('draws only the still path under reduced motion: no gradient, no animate', () => {
    stubReducedMotion(true);
    const s = scene();
    const beam = createBeam({ container: s.container, from: s.from, to: s.to, curvature: 0 });
    const svg = s.container.querySelector('svg') as SVGSVGElement;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelectorAll('path')).toHaveLength(1);
    expect(svg.querySelector('.fx-beam-gradient')).toBeNull();
    expect(svg.querySelector('animate')).toBeNull();
    expect(svg.querySelector('path')?.getAttribute('d')).toBe('M 100,25 Q 250,25 400,25');
    beam.stop();
  });

  it('stop() disconnects every observer and listener, removes the svg and is safe twice', () => {
    stubReducedMotion(false);
    const watchers = stubResizeObserver();
    const s = scene();
    const beam = createBeam({ container: s.container, from: s.from, to: s.to, curvature: 0 });
    beam.stop();
    expect(watchers[0]?.disconnect).toHaveBeenCalled();
    expect(s.container.querySelector('svg')).toBeNull();
    expect(s.container.style.position).toBe('');
    const before = s.container.innerHTML;
    s.place(s.to, 100, 100, 100, 50);
    window.dispatchEvent(new Event('resize'));
    expect(s.container.innerHTML).toBe(before);
    expect(() => beam.stop()).not.toThrow();
    expect(() => beam.refresh()).not.toThrow();
  });
});
