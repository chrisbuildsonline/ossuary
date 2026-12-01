// Ported from Magic UI BlurFade (https://magicui.design, MIT, (c) Magic UI) to plain TypeScript and CSS.
import { type Effect, animateEl, inView, reducedMotion } from './motion';

export type BlurFadeOptions = {
  /** Extra delay before the first element, in ms. */
  delay?: number;
  /** Gap between siblings, in ms. */
  step?: number;
  /** One element's entrance, in ms. */
  duration?: number;
  /** Start offset in px (the element rises this far). */
  rise?: number;
  /** Start blur in px. */
  blur?: number;
  /** A resolved easing; by default the `--ease-out` token, or `ease-out` when it is not declared. */
  easing?: string;
};

/** Magic UI starts every entrance 40ms late. */
const BASE_DELAY = 40;

/** The delay of the element at `index`: 40ms plus `delay` plus `index * step`. Pure. */
export function fadeDelay(index: number, { delay = 0, step = 60 }: Pick<BlurFadeOptions, 'delay' | 'step'> = {}): number {
  return BASE_DELAY + delay + index * step;
}

const tokenEasing = (doc: Document): string => getComputedStyle(doc.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out';

/**
 * Entrance of opacity, blur and a short rise, one Web Animation per element, started when it is in view.
 * `fill: backwards` holds the first frame only during the delay; the element carries no style of its own,
 * so without script, or once the animation ends, the content is in place. Page chrome only, never item cards.
 */
export function blurFade(els: Iterable<HTMLElement>, options: BlurFadeOptions = {}): Effect {
  if (reducedMotion()) return { stop() {} };
  const { duration = 400, rise = 6, blur = 6 } = options;
  const list = [...els];
  const animations: Animation[] = [];
  const cancels: (() => void)[] = [];
  let live = true;

  list.forEach((el, index) => {
    const cancel = inView(el, () => {
      if (!live) return;
      const animation = animateEl(
        el,
        [
          { opacity: 0, filter: `blur(${blur}px)`, transform: `translateY(${rise}px)` },
          { opacity: 1, filter: 'blur(0px)', transform: 'translateY(0px)' },
        ],
        { duration, delay: fadeDelay(index, options), easing: options.easing ?? tokenEasing(el.ownerDocument), fill: 'backwards' },
      );
      if (animation) animations.push(animation);
    });
    cancels.push(cancel);
  });

  return {
    stop() {
      if (!live) return;
      live = false;
      for (const cancel of cancels) cancel();
      for (const animation of animations) animation.cancel();
      animations.length = 0;
    },
  };
}
