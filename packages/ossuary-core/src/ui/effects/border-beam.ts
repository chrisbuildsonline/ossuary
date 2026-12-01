// Ported from Magic UI BorderBeam (https://magicui.design, MIT, (c) Magic UI) to plain TypeScript and CSS.
import { type Effect, ensureEffectStyles, reducedMotion } from './motion';

export type BorderBeamOptions = {
  /** Side of the square light, in px. */
  size?: number;
  /** One lap, in ms. */
  duration?: number;
  /** Start delay, in ms. */
  delay?: number;
  /** Gradient start and end: token references such as `var(--motif-flame)`. */
  from?: string;
  to?: string;
};

/**
 * A short light that travels round the border of a rounded box and follows its radius.
 * The layer is a transparent 1.5px border masked so only the ring shows, with one gradient square moved
 * along `offset-path: rect(...)` (see effects.css). Draws nothing under reduced motion.
 */
export function borderBeam(box: HTMLElement, options: BorderBeamOptions = {}): Effect {
  if (reducedMotion()) return { stop() {} };
  const { size = 200, duration = 6000, delay = 0, from = 'var(--motif-flame)', to = 'var(--accent)' } = options;
  ensureEffectStyles(box.ownerDocument);

  const radius = getComputedStyle(box).borderRadius || box.style.borderRadius || 'var(--r-lg)';
  const position = getComputedStyle(box).position;
  const placed = position !== '' && position !== 'static';
  if (!placed) box.style.position = 'relative';

  const layer = box.ownerDocument.createElement('span');
  layer.className = 'fx-layer fx-border-beam';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.borderRadius = radius;
  const light = box.ownerDocument.createElement('span');
  light.className = 'fx-border-beam-light';
  light.style.setProperty('--fx-radius', radius);
  light.style.setProperty('--fx-size', `${size}px`);
  light.style.setProperty('--fx-duration', `${duration}ms`);
  light.style.setProperty('--fx-delay', `${delay}ms`);
  light.style.setProperty('--fx-from', from);
  light.style.setProperty('--fx-to', to);
  layer.append(light);
  box.append(layer);

  let live = true;
  return {
    stop() {
      if (!live) return;
      live = false;
      layer.remove();
      if (!placed) box.style.position = '';
    },
  };
}
