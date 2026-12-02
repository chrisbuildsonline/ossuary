// The finale of the raise: labelled chips for the JSON keys that build the frame, then a frame that grows to fill the
// screen, holds, and settles back into its panel (requirement 39). Everything here is decoration over the same words the
// checks already say, so it is all `aria-hidden` and the reduced-motion run skips it. The pure parts come first.
import { type BoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { type Box, animateEl } from '../../../../packages/ossuary-core/src/ui/effects/index.ts';
import type { SummonParts } from './summon';

/** How long each part of the finale takes, in ms. With the flight and the frame step they come to 3.95 s. */
export const FINALE_TIMINGS = { grow: 500, hold: 1000, settle: 450 } as const;

export type ChipKey = 'name' | 'copy' | 'lifespans' | 'stages' | 'theme';

export interface ChipPlan {
  key: ChipKey;
  /** The key as it is written in the JSON: `"name"`. */
  label: string;
  /** The slot of the frame this key builds: 0 the bar, 1 the headline, 2 and 3 the cards, 4 the pill. */
  slot: number;
}

export interface Point {
  x: number;
  y: number;
}

/** The JSON keys that build the frame, in the order of the slots they fill. A key the spec does not have gets no chip. Pure. */
export function planChips(spec: BoneSpec): ChipPlan[] {
  const has: Record<ChipKey, boolean> = {
    name: true,
    copy: spec.copy !== undefined,
    lifespans: true,
    stages: spec.lifespans.some((l) => l.stages.length > 0),
    theme: spec.theme !== undefined,
  };
  const slots: readonly ChipKey[] = ['name', 'copy', 'lifespans', 'stages', 'theme'];
  return slots.flatMap((key, slot) => (has[key] ? [{ key, label: `"${key}"`, slot }] : []));
}

/** Where chip `index` starts: a fixed point in the JSON panel, a little lower for each chip, so a replay flies the same way. Pure. */
export function chipFrom(origin: Box, index: number): Point {
  return { x: origin.x + origin.width * (0.18 + 0.12 * (index % 4)), y: origin.y + origin.height * (0.12 + 0.14 * index) };
}

/** An estimate of a chip's box: layout is not there in a unit test, and the chip is decoration, so 8px a character and its padding will do. Pure. */
export function chipSize(label: string): { width: number; height: number } {
  return { width: label.length * 8 + 16, height: 24 };
}

/** The space kept between a moved item and the title it makes way for, in px. */
const GAP = 4;
type Half = { width: number; height: number };

/** Whether an item centred at `at`, with half sizes `half`, covers part of `box`. A box with no area is never covered. */
const meets = (at: Point, half: Half, box: Box): boolean =>
  box.width > 0 && box.height > 0 && at.x - half.width < box.x + box.width && at.x + half.width > box.x && at.y - half.height < box.y + box.height && at.y + half.height > box.y;

const within = (at: Point, half: Half, bounds: Box): boolean =>
  at.x - half.width >= bounds.x && at.x + half.width <= bounds.x + bounds.width && at.y - half.height >= bounds.y && at.y + half.height <= bounds.y + bounds.height;

/**
 * Pulls the centre of an item inside `bounds` on each axis, so the whole item (its half sizes) is inside. An axis where the item is
 * larger than the bounds, or the bounds have no size (a page with no layout), is left as it is. Pure.
 */
export function keepInside(center: Point, half: Half, bounds: Box): Point {
  const along = (n: number, from: number, size: number, room: number): number => {
    const lo = from + room;
    const hi = from + size - room;
    return lo > hi ? n : Math.min(hi, Math.max(lo, n));
  };
  return { x: along(center.x, bounds.x, bounds.width, half.width), y: along(center.y, bounds.y, bounds.height, half.height) };
}

/**
 * Keeps an item (a chip or a bone) off the boxes in `avoid`, the app's title text. Returns `center` when the item does not meet
 * any of them. Otherwise it tries the spot right of, left of, below and above the box it meets, in that order, and returns the
 * first one that is inside `bounds` and meets no box to avoid. Returns `undefined` when none fits: the item is then not drawn,
 * because it must never land on the title. `half` is the item's half width and half height at its largest scale. Pure.
 */
export function clearOfBox(center: Point, half: Half, avoid: readonly Box[], bounds: Box): Point | undefined {
  const hit = avoid.filter((a) => meets(center, half, a));
  if (hit.length === 0) return center;
  // A spot beside the title keeps the item's place along the other axis, pulled inside the bounds so a tall item still fits.
  const { x, y } = keepInside(center, half, bounds);
  const spots = hit.flatMap((a): Point[] => [
    { x: a.x + a.width + GAP + half.width, y },
    { x: a.x - GAP - half.width, y },
    { x, y: a.y + a.height + GAP + half.height },
    { x, y: a.y - GAP - half.height },
  ]);
  return spots.find((spot) => within(spot, half, bounds) && !avoid.some((a) => meets(spot, half, a)));
}

/** The two keyframes of a move from one box to another, in px, for a `position: fixed` element. Reverse the arguments to settle. Pure. */
export function growKeyframes(from: Box, to: Box, radius: { from: string; to: string }): Keyframe[] {
  const at = (box: Box, borderRadius: string): Keyframe => ({
    top: `${box.y}px`,
    left: `${box.x}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    borderRadius,
  });
  return [at(from, radius.from), at(to, radius.to)];
}

export interface FinaleDeps {
  /** The clock of the three parts. The animations run beside it, so a test with no animations still sees the same order. */
  sleep(ms: number): Promise<void>;
  /** Called at the start of each part: `finale:grow`, `finale:hold`, `finale:settle`. */
  onStep?(step: string): void;
}

export interface Finale {
  /** Resolves when the frame is back in its panel and everything the finale added is gone. */
  settled: Promise<void>;
  /** Ends the hold at once (and does nothing after that). Safe to call twice. */
  end(): void;
}

const token = (name: string, fallback: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

/**
 * Grows the frame from its place in its panel to fill the screen (a fixed overlay, drawn by `summon.css` from `data-finale`),
 * holds it, and settles it back. A placeholder of the frame's size keeps the panel from collapsing meanwhile. Nothing moves
 * focus. The caller does not start it under reduced motion.
 */
export function startFinale(parts: Pick<SummonParts, 'page' | 'frame'>, deps: FinaleDeps): Finale {
  const { page, frame } = parts;
  const doc = frame.ownerDocument;
  const box = frame.getBoundingClientRect();
  const from: Box = { x: box.left, y: box.top, width: box.width, height: box.height };
  const to: Box = { x: 0, y: 0, width: doc.documentElement.clientWidth, height: doc.documentElement.clientHeight };
  const radius = getComputedStyle(frame).borderTopLeftRadius || '0px';

  const hole = doc.createElement('div');
  hole.className = 'frame-hold';
  hole.setAttribute('aria-hidden', 'true');
  hole.style.height = `${from.height}px`;
  frame.before(hole);
  frame.dataset.finale = 'grown';
  page.dataset.finale = 'grown';

  const animations: Animation[] = [];
  const play = (keyframes: Keyframe[], options: KeyframeAnimationOptions): void => {
    const animation = animateEl(frame, keyframes, options);
    if (!animation) return;
    // Cancelling an animation rejects its `finished` promise. Nobody awaits it here, so it must not surface as an unhandled rejection.
    animation.finished?.catch(() => undefined);
    animations.push(animation);
  };
  // Escape or a click on the grown frame ends the hold early. Both listeners come off when the finale ends, however it ends.
  let end!: () => void;
  const skipped = new Promise<void>((done) => (end = done));
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') end();
  };
  doc.addEventListener('keydown', onKey);
  frame.addEventListener('click', end);
  const cleanup = (): void => {
    doc.removeEventListener('keydown', onKey);
    frame.removeEventListener('click', end);
    for (const animation of animations.splice(0)) animation.cancel();
    hole.remove();
    delete frame.dataset.finale;
    delete page.dataset.finale;
  };

  const run = async (): Promise<void> => {
    try {
      deps.onStep?.('finale:grow');
      play(growKeyframes(from, to, { from: radius, to: '0px' }), { duration: FINALE_TIMINGS.grow, easing: token('--ease-out', 'ease-out'), fill: 'backwards' });
      await deps.sleep(FINALE_TIMINGS.grow);
      deps.onStep?.('finale:hold');
      await Promise.race([deps.sleep(FINALE_TIMINGS.hold), skipped]);
      deps.onStep?.('finale:settle');
      play(growKeyframes(to, from, { from: '0px', to: radius }), { duration: FINALE_TIMINGS.settle, easing: token('--ease-in-out', 'ease-in-out'), fill: 'forwards' });
      await deps.sleep(FINALE_TIMINGS.settle);
    } finally {
      cleanup();
    }
  };
  return { settled: run(), end };
}
