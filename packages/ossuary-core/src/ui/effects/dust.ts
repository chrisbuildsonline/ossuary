// Ported from Magic UI Particles (https://magicui.design, MIT, (c) Magic UI) to plain TypeScript and CSS.
import { type Effect, cancelFrame, ensureEffectStyles, isCrypt, onModeChange, reducedMotion, requestFrame } from './motion';

/** The most specks ever drawn. */
export const MAX_SPECKS = 60;
/** The brightest a speck can get: low alpha, so the dust stays a mood and never a distraction. */
const MAX_ALPHA = 0.35;
const MIN_ALPHA = 0.1;

export type Speck = {
  x: number;
  y: number;
  /** Drift toward the pointer, added to x and y when drawn. */
  translateX: number;
  translateY: number;
  size: number;
  alpha: number;
  targetAlpha: number;
  dx: number;
  dy: number;
  /** How strongly the speck is pulled toward the pointer. */
  magnetism: number;
  /** 0 is bone (`--text`), 1 is ember (`--motif-flame`). */
  tint: 0 | 1;
};

export type Rng = () => number;

function speck(rng: Rng, w: number, h: number): Speck {
  const x = Math.floor(rng() * w);
  const y = Math.floor(rng() * h);
  const size = Math.floor(rng() * 2) + 0.4;
  const targetAlpha = MIN_ALPHA + rng() * (MAX_ALPHA - MIN_ALPHA);
  const dx = (rng() - 0.5) * 0.1;
  const dy = (rng() - 0.5) * 0.1;
  const magnetism = 0.1 + rng() * 4;
  const tint: 0 | 1 = rng() < 1 / 6 ? 1 : 0;
  return { x, y, translateX: 0, translateY: 0, size, alpha: 0, targetAlpha, dx, dy, magnetism, tint };
}

/** `count` specks (never more than 60) inside a `w` by `h` canvas. Pure: the same rng gives the same specks. */
export function seedDust(count: number, rng: Rng, w: number, h: number): Speck[] {
  const n = Number.isFinite(count) ? Math.min(MAX_SPECKS, Math.max(0, Math.floor(count))) : 0;
  return Array.from({ length: n }, () => speck(rng, w, h));
}

export type DustFrame = {
  w: number;
  h: number;
  /** The pointer relative to the canvas centre. */
  pointer: { x: number; y: number };
  rng: Rng;
  staticity?: number;
  ease?: number;
};

/** One frame: fade in (or out near an edge), drift, ease toward the pointer, respawn what left. Pure. */
export function stepDust(specks: readonly Speck[], { w, h, pointer, rng, staticity = 50, ease = 50 }: DustFrame): Speck[] {
  return specks.map((s) => {
    const closest = Math.min(s.x + s.translateX - s.size, w - s.x - s.translateX - s.size, s.y + s.translateY - s.size, h - s.y - s.translateY - s.size);
    const edge = Math.max(0, closest / 20);
    let alpha: number;
    if (edge > 1) alpha = Math.min(s.targetAlpha, s.alpha + 0.02);
    else alpha = s.targetAlpha * edge;
    const x = s.x + s.dx;
    const y = s.y + s.dy;
    const translateX = s.translateX + (pointer.x / (staticity / s.magnetism) - s.translateX) / ease;
    const translateY = s.translateY + (pointer.y / (staticity / s.magnetism) - s.translateY) / ease;
    if (x < -s.size || x > w + s.size || y < -s.size || y > h + s.size) return speck(rng, w, h);
    return { ...s, x, y, translateX, translateY, alpha: Math.min(MAX_ALPHA, alpha) };
  });
}

export type DustOptions = {
  /** How many specks, at most 60. */
  count?: number;
  /** The random source. Pass a seeded one in a test. */
  rng?: Rng;
};

/**
 * A canvas of slow specks of bone dust behind a page, sized to `host`. Crypt only: in light the canvas is removed
 * and the loop stops, and both come back with the crypt. The loop pauses while the tab is hidden. The canvas
 * is `aria-hidden` and takes no pointer events. Nothing is drawn under reduced motion.
 */
export function startDust(host: HTMLElement, options: DustOptions = {}): Effect {
  if (reducedMotion()) return { stop() {} };
  const { count = 40, rng = Math.random } = options;
  const doc = host.ownerDocument;
  ensureEffectStyles(doc);

  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let specks: Speck[] = [];
  let frame: number | null = null;
  let watcher: ResizeObserver | undefined;
  let hostPlaced = true;
  let width = 0;
  let height = 0;
  let bone = '';
  let ember = '';
  const pointer = { x: 0, y: 0 };

  const colour = (name: string): string => getComputedStyle(doc.documentElement).getPropertyValue(name).trim();

  const size = (): void => {
    if (!canvas) return;
    const rect = host.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const ratio = Math.min(globalThis.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  const draw = (): void => {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    for (const s of specks) {
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.tint === 1 ? ember : bone;
      ctx.beginPath();
      ctx.arc(s.x + s.translateX, s.y + s.translateY, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const loop = (): void => {
    frame = null;
    specks = stepDust(specks, { w: width, h: height, pointer, rng });
    draw();
    frame = requestFrame(loop);
  };

  const onPointer = (event: Event): void => {
    const e = event as PointerEvent;
    const rect = host.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    if (Math.abs(x) <= rect.width / 2 && Math.abs(y) <= rect.height / 2) {
      pointer.x = x;
      pointer.y = y;
    }
  };

  const onVisibility = (): void => {
    if (doc.hidden) {
      cancelFrame(frame);
      frame = null;
    } else if (frame === null && canvas) frame = requestFrame(loop);
  };

  const build = (): void => {
    if (canvas) return;
    const position = getComputedStyle(host).position;
    hostPlaced = position !== '' && position !== 'static';
    if (!hostPlaced) host.style.position = 'relative';
    canvas = doc.createElement('canvas');
    canvas.className = 'fx-dust';
    canvas.setAttribute('aria-hidden', 'true');
    host.prepend(canvas);
    host.setAttribute('data-dust', '');
    ctx = canvas.getContext('2d');
    bone = colour('--text');
    ember = colour('--motif-flame');
    size();
    specks = seedDust(count, rng, width, height);
    watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : undefined;
    watcher?.observe(host);
    doc.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointermove', onPointer);
    if (!doc.hidden) frame = requestFrame(loop);
  };

  const teardown = (): void => {
    cancelFrame(frame);
    frame = null;
    watcher?.disconnect();
    watcher = undefined;
    doc.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pointermove', onPointer);
    ctx?.clearRect(0, 0, width, height);
    canvas?.remove();
    host.removeAttribute('data-dust');
    canvas = null;
    ctx = null;
    specks = [];
    if (!hostPlaced) host.style.position = '';
  };

  if (isCrypt(doc)) build();
  const offMode = onModeChange((crypt) => (crypt ? build() : teardown()), doc);

  let live = true;
  return {
    stop() {
      if (!live) return;
      live = false;
      offMode();
      teardown();
    },
  };
}
