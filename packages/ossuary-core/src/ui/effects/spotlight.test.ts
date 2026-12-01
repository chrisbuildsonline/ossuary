// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { spotlight } from './spotlight';
import { stubReducedMotion } from './stubs';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const card = () => {
  const el = document.createElement('a');
  el.href = '#';
  el.textContent = 'A card';
  el.getBoundingClientRect = () => ({ x: 10, y: 20, left: 10, top: 20, width: 300, height: 200, right: 310, bottom: 220, toJSON: () => ({}) }) as DOMRect;
  document.body.append(el);
  return el;
};

/** A pointer event of the given kind, whatever happy-dom does with PointerEvent. */
const pointer = (type: string, pointerType: string, clientX = 0, clientY = 0) => {
  const e = new MouseEvent(type, { clientX, clientY, bubbles: true });
  Object.defineProperty(e, 'pointerType', { value: pointerType });
  return e;
};
const spot = (el: HTMLElement) => ({
  glow: el.querySelector('.fx-spotlight') as HTMLElement,
  edge: el.querySelector('.fx-spotlight-edge') as HTMLElement,
});

describe('spotlight', () => {
  it('adds two aria-hidden layers below the text, with the light parked off the card', () => {
    stubReducedMotion(false);
    const el = card();
    spotlight(el);
    const { glow, edge } = spot(el);
    for (const layer of [glow, edge]) {
      expect(layer.getAttribute('aria-hidden')).toBe('true');
      expect(layer.classList.contains('fx-layer')).toBe(true);
      expect(layer.hasAttribute('tabindex')).toBe(false);
      expect(layer.hasAttribute('role')).toBe(false);
    }
    // First children: the text and anything else the card holds comes after, so it paints above.
    expect(el.children[0]).toBe(glow);
    expect(el.children[1]).toBe(edge);
    expect(el.textContent).toBe('A card');
    expect(el.style.getPropertyValue('--spot-x')).toBe('-220px');
    expect(el.style.getPropertyValue('--spot-y')).toBe('-220px');
    expect(el.style.getPropertyValue('--spot-size')).toBe('220px');
    expect(el.hasAttribute('data-spotlight')).toBe(true);
  });

  it('follows a mouse inside the card and a pen too', () => {
    stubReducedMotion(false);
    const el = card();
    spotlight(el);
    el.dispatchEvent(pointer('pointermove', 'mouse', 60, 90));
    expect(el.style.getPropertyValue('--spot-x')).toBe('50px');
    expect(el.style.getPropertyValue('--spot-y')).toBe('70px');
    el.dispatchEvent(pointer('pointermove', 'pen', 110, 120));
    expect(el.style.getPropertyValue('--spot-x')).toBe('100px');
    expect(el.style.getPropertyValue('--spot-y')).toBe('100px');
  });

  it('ignores touch', () => {
    stubReducedMotion(false);
    const el = card();
    spotlight(el);
    el.dispatchEvent(pointer('pointermove', 'touch', 60, 90));
    expect(el.style.getPropertyValue('--spot-x')).toBe('-220px');
  });

  it('moves the light off the card when the pointer leaves', () => {
    stubReducedMotion(false);
    const el = card();
    spotlight(el, { size: 120 });
    el.dispatchEvent(pointer('pointermove', 'mouse', 60, 90));
    el.dispatchEvent(pointer('pointerleave', 'mouse'));
    expect(el.style.getPropertyValue('--spot-x')).toBe('-120px');
    expect(el.style.getPropertyValue('--spot-y')).toBe('-120px');
  });

  it('does not touch the card behaviour: no prevented events, no tabindex, no role, no size', () => {
    stubReducedMotion(false);
    const el = card();
    spotlight(el);
    const move = pointer('pointermove', 'mouse', 60, 90);
    el.dispatchEvent(move);
    expect(move.defaultPrevented).toBe(false);
    expect(el.hasAttribute('tabindex')).toBe(false);
    expect(el.hasAttribute('role')).toBe(false);
    expect(el.style.width).toBe('');
    expect(el.style.height).toBe('');
  });

  it('draws no light under reduced motion', () => {
    stubReducedMotion(true);
    const el = card();
    const fx = spotlight(el);
    expect(el.children).toHaveLength(0);
    expect(el.hasAttribute('data-spotlight')).toBe(false);
    el.dispatchEvent(pointer('pointermove', 'mouse', 60, 90));
    expect(el.style.getPropertyValue('--spot-x')).toBe('');
    expect(() => fx.stop()).not.toThrow();
  });

  it('stop() removes the layers, the properties and the listeners, and is safe twice', () => {
    stubReducedMotion(false);
    const el = card();
    const fx = spotlight(el);
    fx.stop();
    expect(el.querySelector('.fx-spotlight')).toBeNull();
    expect(el.querySelector('.fx-spotlight-edge')).toBeNull();
    expect(el.hasAttribute('data-spotlight')).toBe(false);
    expect(el.style.getPropertyValue('--spot-x')).toBe('');
    el.dispatchEvent(pointer('pointermove', 'mouse', 60, 90));
    expect(el.style.getPropertyValue('--spot-x')).toBe('');
    expect(() => fx.stop()).not.toThrow();
  });
});
