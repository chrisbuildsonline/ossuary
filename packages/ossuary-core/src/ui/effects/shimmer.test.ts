// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contrastRatio } from '../../schema/contrast';
import { mixHex } from '../color';
import { shimmer } from './shimmer';
import { stubReducedMotion } from './stubs';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const pill = () => {
  const a = document.createElement('a');
  a.className = 'pill';
  a.textContent = 'Raise a new app';
  document.body.append(a);
  return a;
};

describe('shimmer', () => {
  it('puts one aria-hidden sweep layer behind the label and leaves the label and the pill colours alone', () => {
    stubReducedMotion(false);
    const el = pill();
    shimmer(el);
    const layer = el.querySelector('.fx-shimmer') as HTMLElement;
    expect(el.querySelectorAll('.fx-shimmer')).toHaveLength(1);
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.classList.contains('fx-layer')).toBe(true);
    expect(el.firstElementChild).toBe(layer);
    expect(layer.hasAttribute('tabindex')).toBe(false);
    expect(layer.hasAttribute('role')).toBe(false);
    expect(el.textContent).toBe('Raise a new app');
    expect(el.hasAttribute('data-shimmer')).toBe(true);
    expect(el.style.color).toBe('');
    expect(el.style.background).toBe('');
    expect(el.style.backgroundColor).toBe('');
  });

  it('holds the slide, the spin and the pill face the Magic UI way', () => {
    stubReducedMotion(false);
    const el = pill();
    shimmer(el);
    const layer = el.querySelector('.fx-shimmer') as HTMLElement;
    expect(layer.querySelector('.fx-shimmer-sweep .fx-shimmer-slide .fx-shimmer-spin')).not.toBeNull();
    expect(layer.querySelector('.fx-shimmer-face')).not.toBeNull();
  });

  it('sweeps in the hover ink and takes its timing from the options', () => {
    stubReducedMotion(false);
    const el = pill();
    shimmer(el, { duration: 2000 });
    const layer = el.querySelector('.fx-shimmer') as HTMLElement;
    expect(layer.style.getPropertyValue('--fx-shimmer')).toBe('var(--ink-hover)');
    expect(layer.style.getPropertyValue('--fx-duration')).toBe('2000ms');
    expect(layer.style.getPropertyValue('--fx-spread')).toBe('90deg');
  });

  it('draws no sweep under reduced motion', () => {
    stubReducedMotion(true);
    const el = pill();
    const fx = shimmer(el);
    expect(el.querySelector('.fx-shimmer')).toBeNull();
    expect(el.hasAttribute('data-shimmer')).toBe(false);
    expect(() => fx.stop()).not.toThrow();
  });

  it('stop() removes the layer and the mark, and is safe twice', () => {
    stubReducedMotion(false);
    const el = pill();
    const fx = shimmer(el);
    expect(el.style.position).toBe('relative');
    fx.stop();
    expect(el.querySelector('.fx-shimmer')).toBeNull();
    expect(el.hasAttribute('data-shimmer')).toBe(false);
    expect(el.style.position).toBe('');
    expect(() => fx.stop()).not.toThrow();
    expect(el.textContent).toBe('Raise a new app');
  });
});

describe('the label on the brightest frame', () => {
  const tokens = readFileSync(join(import.meta.dirname, '../tokens.css'), 'utf8');
  const lightBlock = /:root\[data-mode="light"\]\s*\{([^}]*)\}/.exec(tokens)?.[1] ?? '';
  const read = (name: string, light: boolean) => {
    const find = (text: string) => new RegExp(`${name}:\\s*(#[0-9a-f]{6});`, 'i').exec(text)?.[1];
    const value = (light ? find(lightBlock) : undefined) ?? find(tokens);
    if (!value) throw new Error(`${name} is not #rrggbb in tokens.css`);
    return value;
  };
  const css = readFileSync(join(import.meta.dirname, 'effects.css'), 'utf8');
  /** The inner highlight: this share of the text colour over the lit face. */
  const highlight = Number(/--fx-highlight:\s*(\d+)%/.exec(css)?.[1]) / 100;

  it('sweeps in --ink-hover, the only colour the sweep takes, and never sets a label colour', () => {
    expect(css).toMatch(/--fx-shimmer/);
    expect(css).not.toMatch(/\.fx-shimmer[^{]*\{[^}]*\bcolor:/);
    expect(Number.isFinite(highlight)).toBe(true);
    expect(highlight).toBeLessThanOrEqual(0.15);
  });

  it.each([false, true])('keeps the label at 4.5:1 or better (light: %s)', (light) => {
    const lit = read('--ink-hover', light);
    const label = read('--on-ink', light);
    expect(contrastRatio(label, lit)).toBeGreaterThanOrEqual(4.5);
    // The brightest frame with the inner highlight on top of it.
    expect(contrastRatio(label, mixHex(label, lit, highlight))).toBeGreaterThanOrEqual(4.5);
  });
});
