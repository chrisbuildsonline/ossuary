// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { animateEl, effectsCss, ensureEffectStyles, inView, isCrypt, onModeChange, reducedMotion, requestFrame } from './motion';
import { stubReducedMotion } from './stubs';

afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.mode;
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('reducedMotion', () => {
  it('follows the media query', () => {
    stubReducedMotion(true);
    expect(reducedMotion()).toBe(true);
    stubReducedMotion(false);
    expect(reducedMotion()).toBe(false);
  });

  it('is false where matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(reducedMotion()).toBe(false);
  });
});

describe('isCrypt and onModeChange', () => {
  it('reads the mode from <html data-mode>: anything but light is the crypt', () => {
    expect(isCrypt()).toBe(true);
    document.documentElement.dataset.mode = 'crypt';
    expect(isCrypt()).toBe(true);
    document.documentElement.dataset.mode = 'light';
    expect(isCrypt()).toBe(false);
  });

  it('calls back when the mode flips and stops after the returned function runs', async () => {
    const heard: boolean[] = [];
    const off = onModeChange((crypt) => heard.push(crypt));
    document.documentElement.dataset.mode = 'light';
    await settle();
    document.documentElement.dataset.mode = 'crypt';
    await settle();
    expect(heard).toEqual([false, true]);
    off();
    off();
    document.documentElement.dataset.mode = 'light';
    await settle();
    expect(heard).toEqual([false, true]);
  });

  it('does not call back when the attribute changes but the crypt/light answer does not', async () => {
    const heard = vi.fn();
    const off = onModeChange(heard);
    document.documentElement.dataset.mode = 'crypt';
    await settle();
    expect(heard).not.toHaveBeenCalled();
    off();
  });
});

describe('inView', () => {
  it('runs at once where IntersectionObserver is missing', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const seen = vi.fn();
    inView(document.createElement('div'), seen);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('waits for the element to intersect, runs once and disconnects', () => {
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
    const seen = vi.fn();
    inView(document.createElement('div'), seen);
    expect(seen).not.toHaveBeenCalled();
    notify([{ isIntersecting: false }]);
    expect(seen).not.toHaveBeenCalled();
    notify([{ isIntersecting: true }]);
    notify([{ isIntersecting: true }]);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalled();
  });

  it('the returned function disconnects without running', () => {
    const disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect = disconnect;
      },
    );
    const seen = vi.fn();
    inView(document.createElement('div'), seen)();
    expect(disconnect).toHaveBeenCalled();
    expect(seen).not.toHaveBeenCalled();
  });
});

describe('frames and animations', () => {
  it('requestFrame returns null under reduced motion and does not call the browser', () => {
    const raf = vi.fn(() => 1);
    vi.stubGlobal('requestAnimationFrame', raf);
    stubReducedMotion(true);
    expect(requestFrame(() => {})).toBeNull();
    expect(raf).not.toHaveBeenCalled();
    stubReducedMotion(false);
    expect(requestFrame(() => {})).toBe(1);
  });

  it('animateEl returns null under reduced motion or without the Web Animations API', () => {
    const el = document.createElement('div');
    const animate = vi.fn(() => ({}) as Animation);
    (el as unknown as { animate: unknown }).animate = animate;
    stubReducedMotion(true);
    expect(animateEl(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 10 })).toBeNull();
    stubReducedMotion(false);
    expect(animateEl(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 10 })).not.toBeNull();
    expect(animate).toHaveBeenCalledTimes(1);
    (el as unknown as { animate: unknown }).animate = undefined;
    expect(animateEl(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 10 })).toBeNull();
  });
});

describe('ensureEffectStyles', () => {
  it('adopts the shared sheet once', () => {
    const before = document.adoptedStyleSheets.length;
    ensureEffectStyles(document);
    ensureEffectStyles(document);
    expect(document.adoptedStyleSheets.length).toBe(before + 1);
  });

  it('is tokens only: no colour literal, and the layers never take the pointer', () => {
    expect(effectsCss).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    expect(effectsCss).toMatch(/pointer-events:\s*none/);
  });
});
