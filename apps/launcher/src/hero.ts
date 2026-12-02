// The launcher hero (requirement 13): what people lose, and what the skeleton does about it, in the first screen.
// A small chip reads bone.json with the caption "Each app is one bone.json", and three beams run from it to the three app cards.
// The chip is plain text, the beams are decoration (aria-hidden), and the meaning of the page never depends on them.
import { h, isDesktop, svg } from '../../../packages/ossuary-core/src/ui/elements/base.ts';
import { type BeamHandle, type Effect, createBeam, isCrypt, onModeChange, reducedMotion } from '../../../packages/ossuary-core/src/ui/effects/index.ts';
import { glyph } from '../../../packages/ossuary-core/src/ui/glyphs.ts';

/** What people lose. Plain text in the lede, above the sentence about the bone spec. */
export const STAKES = 'The TV that died a week after its warranty. The milk you poured out. The library fine.';
export const CAPTION = 'Each app is one bone.json';

export type HeroLayout = 'phone' | 'desktop';

export interface HeroBeam {
  card: HTMLElement;
  /** The mark on the chip where the beam starts. */
  from: HTMLElement;
  /** The mark on the card where it ends: the middle of its top edge on desktop, of its left edge on a phone. */
  to: HTMLElement;
  svg: SVGElement;
  beam: BeamHandle;
}

export interface HeroHandle {
  figure: HTMLElement;
  /** One per card, in the order of the cards. Made again when the window crosses 900px. */
  readonly beams: readonly HeroBeam[];
  layout(): HeroLayout;
  stop(): void;
}

export interface HeroOptions {
  /** Draw the beams. Without them the hero is the chip and its caption alone. Default true. */
  beams?: boolean;
}

/** How far each beam bows. A beam to a card beside the chip drops below the straight line, the middle one runs straight. */
function curvatureOf(index: number, count: number, layout: HeroLayout): number {
  if (layout === 'phone') return 24;
  return index === Math.floor((count - 1) / 2) ? 0 : -30;
}

/**
 * Builds the chip and its caption in `root` (the `main.launcher`), just before the cards, and runs a beam from the chip to each
 * of `cards`. The beams are pulses in the crypt and still lines under reduced motion and in light. They end on measured marks
 * inside the cards, so they follow a tilted, hovered or resized card, and they are made again for the other arrangement when
 * the window crosses 900px.
 */
export function mountHero(root: HTMLElement, cards: readonly HTMLElement[], options: HeroOptions = {}): HeroHandle {
  const doc = root.ownerDocument;
  const drawBeams = options.beams ?? true;
  const start = h('span', { class: 'beam-start', 'aria-hidden': 'true' });
  const chip = h('span', { class: 'chip' }, svg(glyph('bone')), 'bone.json', drawBeams ? start : null);
  const figure = h('figure', { class: 'hero' }, chip, h('figcaption', {}, CAPTION));
  const apps = root.querySelector('.apps');
  if (apps) apps.before(figure);
  else root.append(figure);

  const docks = drawBeams ? cards.map(() => h('span', { class: 'beam-dock', 'aria-hidden': 'true' })) : [];
  cards.forEach((card, i) => docks[i] && card.append(docks[i] as HTMLElement));

  let made: HeroBeam[] = [];
  let layout: HeroLayout = isDesktop() ? 'desktop' : 'phone';
  let live = true;

  const refreshAll = (): void => {
    for (const b of made) b.beam.refresh();
  };
  const build = (): void => {
    for (const b of made) b.beam.stop();
    layout = isDesktop() ? 'desktop' : 'phone';
    made = cards.map((card, i) => {
      const to = docks[i] as HTMLElement;
      // A pulse always travels from the chip to the card, so it runs backwards for a card to the left of the chip.
      const leftOfChip = layout === 'desktop' && to.getBoundingClientRect().left < start.getBoundingClientRect().left - 1;
      const known = new Set(root.querySelectorAll(':scope > svg.fx-beam'));
      const beam = createBeam({
        container: root,
        from: start,
        to,
        anchor: 'center',
        curvature: curvatureOf(i, cards.length, layout),
        reverse: leftOfChip,
        duration: 3200,
        delay: i * 500,
      });
      // createBeam appends its svg to the container: it is the one that was not there before.
      const drawn = [...root.querySelectorAll<SVGElement>(':scope > svg.fx-beam')].find((s) => !known.has(s));
      return { card, from: start, to, svg: drawn as SVGElement, beam };
    });
  };

  const still = (): boolean => reducedMotion() || !isCrypt(doc);
  const syncStill = (): void => {
    figure.toggleAttribute('data-still', still());
    root.toggleAttribute('data-still', still());
  };
  syncStill();

  const cleanups: (() => void)[] = [];
  if (drawBeams) {
    build();
    cleanups.push(onModeChange(syncStill, doc));
    // A card that is hovered, focused or dealt in glides to its place: measure again when it lands.
    for (const card of cards) {
      card.addEventListener('transitionend', refreshAll);
      cleanups.push(() => card.removeEventListener('transitionend', refreshAll));
    }
    // The cards come in with an entrance (a rise of a few px) that starts a frame or two after load: measure again when it lands.
    const timer = setTimeout(() => {
      const running = cards.flatMap((card) => card.parentElement?.getAnimations?.() ?? []).map((a) => a.finished.catch(() => undefined));
      void Promise.all(running).then(() => live && refreshAll());
    }, 150);
    cleanups.push(() => clearTimeout(timer));
    if (typeof matchMedia === 'function') {
      const query = matchMedia('(min-width: 900px)');
      const onLayout = (): void => {
        if ((isDesktop() ? 'desktop' : 'phone') !== layout) build();
      };
      query.addEventListener?.('change', onLayout);
      cleanups.push(() => query.removeEventListener?.('change', onLayout));
    }
  }

  const effect: Effect = {
    stop() {
      if (!live) return;
      live = false;
      for (const cleanup of cleanups.splice(0)) cleanup();
      for (const b of made) b.beam.stop();
      made = [];
      for (const dock of docks) dock.remove();
      start.remove();
      figure.removeAttribute('data-still');
      root.removeAttribute('data-still');
    },
  };
  return {
    figure,
    get beams() {
      return made;
    },
    layout: () => layout,
    stop: effect.stop,
  };
}
