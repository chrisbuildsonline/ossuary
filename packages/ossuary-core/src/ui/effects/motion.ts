// Shared guards for the effects. No effect reads matchMedia, the mode or the frame clock itself:
// they go through here, so a test controls all of it and reduced motion is honoured in one place.
import { sheet } from '../styles';
import effects from './effects.css?raw';

/** Every effect returns one of these. `stop()` removes its nodes, listeners, observers and frame requests, and is safe to call twice. */
export type Effect = { stop(): void };

export const effectsCss: string = effects;

/** True under `prefers-reduced-motion: reduce`. */
export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** True in the crypt (dark). `tokens.css` declares the crypt on `:root`, so anything but `light` is the crypt. */
export function isCrypt(doc: Document = document): boolean {
  return doc.documentElement.dataset.mode !== 'light';
}

/** Calls back when `<html data-mode>` flips between the crypt and light. Returns the function that stops listening. */
export function onModeChange(cb: (crypt: boolean) => void, doc: Document = document): () => void {
  let last = isCrypt(doc);
  const observer = new MutationObserver(() => {
    const now = isCrypt(doc);
    if (now === last) return;
    last = now;
    cb(now);
  });
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
  return () => observer.disconnect();
}

/** Runs `cb` once, the first time `el` is on screen (at once where IntersectionObserver is missing). Returns a cancel function. */
export function inView(el: Element, cb: () => void, options?: IntersectionObserverInit): () => void {
  if (typeof IntersectionObserver !== 'function') {
    cb();
    return () => {};
  }
  let done = false;
  const observer = new IntersectionObserver((entries) => {
    if (done || !entries.some((e) => e.isIntersecting)) return;
    done = true;
    observer.disconnect();
    cb();
  }, options);
  observer.observe(el);
  return () => {
    done = true;
    observer.disconnect();
  };
}

/** A frame request that never starts under reduced motion (returns null). */
export function requestFrame(cb: FrameRequestCallback): number | null {
  if (reducedMotion()) return null;
  return requestAnimationFrame(cb);
}

export function cancelFrame(id: number | null): void {
  if (id !== null) cancelAnimationFrame(id);
}

/** Element.animate that never runs under reduced motion or without the Web Animations API (returns null). */
export function animateEl(el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation | null {
  if (reducedMotion() || typeof el.animate !== 'function') return null;
  return el.animate(keyframes, options);
}

/** Adds the shared effect sheet to the page once. */
export function ensureEffectStyles(doc: Document = document): void {
  const s = sheet(effects);
  if (!doc.adoptedStyleSheets.includes(s)) doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, s];
}
