// @vitest-environment happy-dom
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubReducedMotion } from './stubs';
import { OssTicker, springEase } from './ticker';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('springEase', () => {
  it('is 0 at 0 and 1 at 1', () => {
    expect(springEase(0)).toBe(0);
    expect(springEase(1)).toBe(1);
  });

  it('never leaves 0..1, also for inputs outside the range', () => {
    fc.assert(
      fc.property(fc.double({ min: -5, max: 5, noNaN: true }), (t) => {
        const v = springEase(t);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }),
    );
  });

  it('only rises: a later time is never lower', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(springEase(hi)).toBeGreaterThanOrEqual(springEase(lo));
      }),
    );
  });

  it('treats NaN as the start', () => {
    expect(springEase(Number.NaN)).toBe(0);
  });
});

/** A manual frame clock. */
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
  vi.stubGlobal('IntersectionObserver', undefined);
  return {
    request,
    cancel,
    pending: () => queue.size,
    step(time: number) {
      const batch = [...queue.entries()];
      queue.clear();
      for (const [, cb] of batch) cb(time);
    },
  };
}

const make = (attrs: Record<string, string>) => {
  const el = document.createElement('oss-ticker') as OssTicker;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  return el;
};
const digits = (el: OssTicker) => el.shadowRoot?.querySelector('[aria-hidden="true"]')?.textContent;
const hidden = (el: OssTicker) => el.shadowRoot?.querySelector('.sr-only')?.textContent;

describe('<oss-ticker>', () => {
  it('holds the final value as visually hidden text from the first frame and hides the moving digits', () => {
    stubReducedMotion(false);
    frames();
    const el = make({ value: '3652', duration: '1000' });
    expect(hidden(el)).toBe('3,652');
    expect(digits(el)).toBe('0');
    const moving = el.shadowRoot?.querySelector('[aria-hidden="true"]');
    expect(moving?.className).toContain('num');
    expect(el.shadowRoot?.querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);
    expect(el.hasAttribute('role')).toBe(false);
    expect(el.hasAttribute('tabindex')).toBe(false);
  });

  it('counts up with the spring, never above the value, and ends on the exact text', () => {
    stubReducedMotion(false);
    const clock = frames();
    const el = make({ value: '3652', duration: '1000' });
    const ended = vi.fn();
    el.addEventListener('oss-ticker-end', ended);
    const seen: number[] = [];
    for (let t = 0; t <= 1200; t += 50) {
      clock.step(t);
      seen.push(Number((digits(el) ?? '').replace(/,/g, '')));
      expect(hidden(el)).toBe('3,652');
    }
    expect(Math.max(...seen)).toBeLessThanOrEqual(3652);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen.some((n) => n > 0 && n < 3652)).toBe(true);
    expect(digits(el)).toBe('3,652');
    expect(ended).toHaveBeenCalledTimes(1);
    expect(clock.pending()).toBe(0);
    clock.step(2000);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('counts from start and keeps a decimal count', () => {
    stubReducedMotion(false);
    const clock = frames();
    const el = make({ value: '12.50', start: '2', duration: '100' });
    clock.step(0);
    expect(Number(digits(el))).toBeGreaterThanOrEqual(2);
    clock.step(500);
    expect(digits(el)).toBe('12.50');
    expect(hidden(el)).toBe('12.50');
  });

  it('shows the final value at once under reduced motion, requests no frame and still reports the end once', async () => {
    stubReducedMotion(true);
    const clock = frames();
    const el = document.createElement('oss-ticker') as OssTicker;
    el.setAttribute('value', '3652');
    const ended = vi.fn();
    el.addEventListener('oss-ticker-end', ended);
    document.body.append(el);
    expect(digits(el)).toBe('3,652');
    expect(hidden(el)).toBe('3,652');
    expect(clock.request).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('waits until it is in view to start', () => {
    stubReducedMotion(false);
    const clock = frames();
    let notify: (entries: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: typeof notify) {
          notify = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    const el = make({ value: '40', duration: '100' });
    expect(clock.request).not.toHaveBeenCalled();
    expect(digits(el)).toBe('0');
    expect(hidden(el)).toBe('40');
    notify([{ isIntersecting: true }]);
    expect(clock.request).toHaveBeenCalled();
  });

  it('cancels its frame when it leaves the page', () => {
    stubReducedMotion(false);
    const clock = frames();
    const el = make({ value: '40', duration: '1000' });
    expect(clock.pending()).toBe(1);
    el.remove();
    expect(clock.cancel).toHaveBeenCalled();
    expect(clock.pending()).toBe(0);
  });

  it('survives a value that is not a number', () => {
    stubReducedMotion(false);
    frames();
    const el = make({ value: 'abc' });
    expect(hidden(el)).toBe('0');
  });
});
