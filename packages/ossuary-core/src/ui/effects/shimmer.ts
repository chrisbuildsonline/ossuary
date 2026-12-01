// Ported from Magic UI ShimmerButton (https://magicui.design, MIT, (c) Magic UI) to plain TypeScript and CSS.
import { type Effect, ensureEffectStyles, reducedMotion } from './motion';

export type ShimmerOptions = {
  /** One slide of the light across the pill, in ms. */
  duration?: number;
};

/**
 * A slow light sweep at the edge of a pill. The layer is the pill's first child, so the label (later in the
 * flow) paints above it. It holds a sliding square, a spinning conic gradient in `--ink-hover` and the pill's
 * own face on top, inset a hair, so only a thin moving light shows. The pill's colours are not touched.
 * No layer under reduced motion.
 */
export function shimmer(pill: HTMLElement, options: ShimmerOptions = {}): Effect {
  if (reducedMotion()) return { stop() {} };
  const { duration = 3000 } = options;
  const doc = pill.ownerDocument;
  ensureEffectStyles(doc);

  const position = getComputedStyle(pill).position;
  const placed = position !== '' && position !== 'static';
  if (!placed) pill.style.position = 'relative';
  pill.setAttribute('data-shimmer', '');

  const part = (className: string, parent: Element): HTMLElement => {
    const el = doc.createElement('span');
    el.className = className;
    parent.append(el);
    return el;
  };
  const layer = doc.createElement('span');
  layer.className = 'fx-layer fx-shimmer';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--fx-shimmer', 'var(--ink-hover)');
  layer.style.setProperty('--fx-duration', `${duration}ms`);
  layer.style.setProperty('--fx-spread', '90deg');
  const sweep = part('fx-shimmer-sweep', layer);
  part('fx-shimmer-spin', part('fx-shimmer-slide', sweep));
  part('fx-shimmer-face', layer);
  pill.prepend(layer);

  let live = true;
  return {
    stop() {
      if (!live) return;
      live = false;
      layer.remove();
      pill.removeAttribute('data-shimmer');
      if (!placed) pill.style.position = '';
    },
  };
}
