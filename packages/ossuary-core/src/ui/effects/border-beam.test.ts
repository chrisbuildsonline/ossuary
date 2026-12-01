// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { borderBeam } from './border-beam';
import { stubReducedMotion } from './stubs';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const box = (radius?: string) => {
  const el = document.createElement('div');
  if (radius) el.style.borderRadius = radius;
  document.body.append(el);
  return el;
};

describe('borderBeam', () => {
  it('adds one aria-hidden layer with the same radius as the box, holding one light', () => {
    stubReducedMotion(false);
    const el = box('20px');
    borderBeam(el);
    const layers = el.querySelectorAll('.fx-border-beam');
    expect(layers).toHaveLength(1);
    const layer = layers[0] as HTMLElement;
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.classList.contains('fx-layer')).toBe(true);
    expect(layer.style.borderRadius).toBe('20px');
    expect(layer.hasAttribute('tabindex')).toBe(false);
    expect(layer.hasAttribute('role')).toBe(false);
    const light = layer.querySelector('.fx-border-beam-light') as HTMLElement;
    expect(light).not.toBeNull();
    expect(light.style.getPropertyValue('--fx-radius')).toBe('20px');
  });

  it('takes its colours and timing from tokens by default and from options when given', () => {
    stubReducedMotion(false);
    const a = box('12px');
    borderBeam(a);
    const light = a.querySelector('.fx-border-beam-light') as HTMLElement;
    expect(light.style.getPropertyValue('--fx-from')).toBe('var(--motif-flame)');
    expect(light.style.getPropertyValue('--fx-to')).toBe('var(--accent)');
    expect(light.style.getPropertyValue('--fx-size')).toBe('200px');
    expect(light.style.getPropertyValue('--fx-duration')).toBe('6000ms');
    const b = box('12px');
    borderBeam(b, { size: 120, duration: 3000, delay: 500, from: 'var(--motif-moon)', to: 'var(--text)' });
    const own = b.querySelector('.fx-border-beam-light') as HTMLElement;
    expect(own.style.getPropertyValue('--fx-from')).toBe('var(--motif-moon)');
    expect(own.style.getPropertyValue('--fx-to')).toBe('var(--text)');
    expect(own.style.getPropertyValue('--fx-size')).toBe('120px');
    expect(own.style.getPropertyValue('--fx-duration')).toBe('3000ms');
    expect(own.style.getPropertyValue('--fx-delay')).toBe('500ms');
  });

  it('falls back to the large radius token when the box has no radius', () => {
    stubReducedMotion(false);
    const el = box();
    borderBeam(el);
    expect((el.querySelector('.fx-border-beam') as HTMLElement).style.borderRadius).toBe('var(--r-lg)');
  });

  it('draws nothing under reduced motion', () => {
    stubReducedMotion(true);
    const el = box('20px');
    const fx = borderBeam(el);
    expect(el.children).toHaveLength(0);
    expect(() => fx.stop()).not.toThrow();
  });

  it('stop() removes the layer, gives back the box position and is safe twice', () => {
    stubReducedMotion(false);
    const el = box('20px');
    const fx = borderBeam(el);
    expect(el.style.position).toBe('relative');
    fx.stop();
    expect(el.querySelector('.fx-border-beam')).toBeNull();
    expect(el.style.position).toBe('');
    expect(() => fx.stop()).not.toThrow();
  });

  it('leaves a box that is already positioned alone', () => {
    stubReducedMotion(false);
    const el = box('20px');
    el.style.position = 'sticky';
    const fx = borderBeam(el);
    expect(el.style.position).toBe('sticky');
    fx.stop();
    expect(el.style.position).toBe('sticky');
  });
});
