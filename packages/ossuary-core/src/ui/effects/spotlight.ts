// Ported from Magic UI MagicCard (https://magicui.design, MIT, (c) Magic UI) to plain TypeScript and CSS.
import { type Effect, ensureEffectStyles, reducedMotion } from './motion';

export type SpotlightOptions = {
  /** Radius of the light, in px. */
  size?: number;
};

/**
 * A soft radial light that follows a mouse (or pen) inside a card, in the card's own accent. Two layers, both
 * first in the card so the text paints above them: a glow, and a border-only copy of it. The light sits off the
 * card (at minus its size) until the pointer arrives and returns there when it leaves. Touch is ignored.
 * No layer and no listener under reduced motion. The card's text, size, focus ring and link are untouched.
 */
export function spotlight(card: HTMLElement, options: SpotlightOptions = {}): Effect {
  if (reducedMotion()) return { stop() {} };
  const { size = 220 } = options;
  const doc = card.ownerDocument;
  ensureEffectStyles(doc);

  const place = (x: number, y: number): void => {
    card.style.setProperty('--spot-x', `${x}px`);
    card.style.setProperty('--spot-y', `${y}px`);
  };
  card.style.setProperty('--spot-size', `${size}px`);
  place(-size, -size);
  card.setAttribute('data-spotlight', '');

  const layer = (className: string): HTMLElement => {
    const el = doc.createElement('span');
    el.className = `fx-layer ${className}`;
    el.setAttribute('aria-hidden', 'true');
    return el;
  };
  const glow = layer('fx-spotlight');
  const edge = layer('fx-spotlight-edge');
  card.prepend(glow, edge);

  const onMove = (event: Event): void => {
    const e = event as PointerEvent;
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    const rect = card.getBoundingClientRect();
    place(e.clientX - rect.left, e.clientY - rect.top);
  };
  const onLeave = (): void => place(-size, -size);
  card.addEventListener('pointermove', onMove);
  card.addEventListener('pointerleave', onLeave);

  let live = true;
  return {
    stop() {
      if (!live) return;
      live = false;
      card.removeEventListener('pointermove', onMove);
      card.removeEventListener('pointerleave', onLeave);
      glow.remove();
      edge.remove();
      card.removeAttribute('data-spotlight');
      for (const name of ['--spot-x', '--spot-y', '--spot-size']) card.style.removeProperty(name);
    },
  };
}
