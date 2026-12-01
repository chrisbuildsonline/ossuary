// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { blurFade, fadeDelay } from './blur-fade';
import { stubReducedMotion } from './stubs';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

type Call = { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn> };

/** Elements whose animate() is recorded. */
function list(n: number) {
  const calls: Call[] = [];
  const els = Array.from({ length: n }, () => {
    const el = document.createElement('div');
    (el as unknown as { animate: unknown }).animate = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
      const cancel = vi.fn();
      calls.push({ el, keyframes, options, cancel });
      return { cancel } as unknown as Animation;
    };
    document.body.append(el);
    return el;
  });
  return { els, calls };
}

describe('fadeDelay', () => {
  it('is the base 40ms plus the delay plus index times step', () => {
    expect(fadeDelay(0, { delay: 0, step: 60 })).toBe(40);
    expect(fadeDelay(3, { delay: 100, step: 60 })).toBe(40 + 100 + 180);
    expect(fadeDelay(2, { delay: 0, step: 0 })).toBe(40);
  });
});

describe('blurFade', () => {
  it('animates each element from opacity 0, a 6px blur and a 6px offset to rest, with fill backwards', () => {
    stubReducedMotion(false);
    vi.stubGlobal('IntersectionObserver', undefined);
    const { els, calls } = list(3);
    blurFade(els);
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      expect(c.keyframes).toEqual([
        { opacity: 0, filter: 'blur(6px)', transform: 'translateY(6px)' },
        { opacity: 1, filter: 'blur(0px)', transform: 'translateY(0px)' },
      ]);
      expect(c.options.fill).toBe('backwards');
      expect(c.options.duration).toBe(400);
      expect(c.options.easing).toBe('ease-out');
    }
  });

  it('staggers the delays by index', () => {
    stubReducedMotion(false);
    vi.stubGlobal('IntersectionObserver', undefined);
    const { els, calls } = list(3);
    blurFade(els, { delay: 100, step: 80 });
    expect(calls.map((c) => c.options.delay)).toEqual([140, 220, 300]);
  });

  it('takes the size, time and easing from options', () => {
    stubReducedMotion(false);
    vi.stubGlobal('IntersectionObserver', undefined);
    const { els, calls } = list(1);
    blurFade(els, { duration: 600, rise: 8, blur: 4, easing: 'linear' });
    expect(calls[0]?.options.duration).toBe(600);
    expect(calls[0]?.options.easing).toBe('linear');
    expect(calls[0]?.keyframes[0]).toEqual({ opacity: 0, filter: 'blur(4px)', transform: 'translateY(8px)' });
  });

  it('starts each element only when it is in view', () => {
    stubReducedMotion(false);
    const notifiers: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
          notifiers.push(cb);
        }
        observe() {}
        disconnect() {}
      },
    );
    const { els, calls } = list(2);
    blurFade(els);
    expect(calls).toHaveLength(0);
    notifiers[1]?.([{ isIntersecting: true }]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.el).toBe(els[1]);
    // The delay follows the position in the list, not the order they came into view.
    expect(calls[0]?.options.delay).toBe(100);
  });

  it('adds no style of its own, so the content is visible without the animation', () => {
    stubReducedMotion(false);
    vi.stubGlobal('IntersectionObserver', undefined);
    const { els } = list(2);
    blurFade(els);
    for (const el of els) {
      expect(el.getAttribute('style')).toBeNull();
      expect(el.getAttribute('aria-hidden')).toBeNull();
    }
  });

  it('plays nothing under reduced motion and touches nothing', () => {
    stubReducedMotion(true);
    const { els, calls } = list(2);
    const fx = blurFade(els);
    expect(calls).toHaveLength(0);
    for (const el of els) expect(el.getAttribute('style')).toBeNull();
    expect(() => fx.stop()).not.toThrow();
  });

  it('plays nothing where the Web Animations API is missing', () => {
    stubReducedMotion(false);
    vi.stubGlobal('IntersectionObserver', undefined);
    const el = document.createElement('div');
    (el as unknown as { animate: unknown }).animate = undefined;
    expect(() => blurFade([el])).not.toThrow();
  });

  it('stop() cancels the animations and the watchers, and is safe twice', () => {
    stubReducedMotion(false);
    vi.stubGlobal('IntersectionObserver', undefined);
    const { els, calls } = list(2);
    const fx = blurFade(els);
    fx.stop();
    for (const c of calls) expect(c.cancel).toHaveBeenCalledTimes(1);
    expect(() => fx.stop()).not.toThrow();
    for (const c of calls) expect(c.cancel).toHaveBeenCalledTimes(1);
  });

  it('stop() before an element is in view means it never starts', () => {
    stubReducedMotion(false);
    let notify: (entries: { isIntersecting: boolean }[]) => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: typeof notify) {
          notify = cb;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const { els, calls } = list(1);
    blurFade(els).stop();
    expect(disconnect).toHaveBeenCalled();
    notify([{ isIntersecting: true }]);
    expect(calls).toHaveLength(0);
  });
});
