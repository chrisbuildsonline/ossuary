// Ported from Magic UI AnimatedBeam (https://magicui.design, MIT, (c) Magic UI) to plain TypeScript and CSS.
import { type Effect, ensureEffectStyles, reducedMotion } from './motion';

/** A box in container coordinates. */
export type Box = { x: number; y: number; width: number; height: number };
export type Point = { x: number; y: number };
export type BeamAnchor = 'auto' | 'center';
export type BeamPathOptions = {
  /** How far the curve bows off the straight line (the curve peaks at half of it). 0 is a straight line. */
  curvature?: number;
  /** `center` joins the two centres (Magic UI). `auto` joins the facing edges, on whichever axis has the larger gap. */
  anchor?: BeamAnchor;
  startOffset?: Partial<Point>;
  endOffset?: Partial<Point>;
};
export type BeamPath = { d: string; length: number; start: Point; end: Point; axis: 'horizontal' | 'vertical' };

const round = (n: number): number => Number(n.toFixed(2));
const centre = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/** The path `M sx,sy Q cx,cy ex,ey` between two boxes. Pure. */
export function beamPath(a: Box, b: Box, options: BeamPathOptions = {}): BeamPath {
  const { curvature = 0, anchor = 'auto', startOffset, endOffset } = options;
  const ca = centre(a);
  const cb = centre(b);
  let start = ca;
  let end = cb;
  let axis: BeamPath['axis'] = Math.abs(cb.x - ca.x) >= Math.abs(cb.y - ca.y) ? 'horizontal' : 'vertical';

  if (anchor === 'auto') {
    const gapX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
    const gapY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
    if (gapX > 0 || gapY > 0) {
      axis = gapY > gapX ? 'vertical' : 'horizontal';
      if (axis === 'vertical') {
        const down = cb.y > ca.y;
        start = { x: ca.x, y: down ? a.y + a.height : a.y };
        end = { x: cb.x, y: down ? b.y : b.y + b.height };
      } else {
        const right = cb.x > ca.x;
        start = { x: right ? a.x + a.width : a.x, y: ca.y };
        end = { x: right ? b.x : b.x + b.width, y: cb.y };
      }
    }
  }

  start = { x: start.x + (startOffset?.x ?? 0), y: start.y + (startOffset?.y ?? 0) };
  end = { x: end.x + (endOffset?.x ?? 0), y: end.y + (endOffset?.y ?? 0) };
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  // Magic UI bows a level run upwards; a vertical run bows to the left.
  const control = axis === 'horizontal' ? { x: mid.x, y: mid.y - curvature } : { x: mid.x - curvature, y: mid.y };

  const steps = 32;
  let length = 0;
  let last = start;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const p = { x: u * u * start.x + 2 * u * t * control.x + t * t * end.x, y: u * u * start.y + 2 * u * t * control.y + t * t * end.y };
    length += Math.hypot(p.x - last.x, p.y - last.y);
    last = p;
  }
  const d = `M ${round(start.x)},${round(start.y)} Q ${round(control.x)},${round(control.y)} ${round(end.x)},${round(end.y)}`;
  return { d, length: round(length), start, end, axis };
}

export type BeamOptions = BeamPathOptions & {
  /** The positioned box the svg fills. Both elements are measured relative to it. */
  container: HTMLElement;
  from: HTMLElement;
  to: HTMLElement;
  /** One pulse, in ms. */
  duration?: number;
  /** Start delay, in ms. */
  delay?: number;
  reverse?: boolean;
  /** Token references: the pulse runs from `startColor` to `endColor`. */
  startColor?: string;
  endColor?: string;
};
export type BeamHandle = Effect & { refresh(): void };

const SVG_NS = 'http://www.w3.org/2000/svg';
let uid = 0;

/**
 * An svg over `container`: a still path between two elements and, unless motion is reduced, a gradient
 * pulse that travels along it (the gradient's coordinates are animated with SMIL, as AnimatedBeam does).
 * It recomputes when the container or either element is resized and when the window is.
 */
export function createBeam(options: BeamOptions): BeamHandle {
  const { container, from, to, duration = 4000, delay = 0, reverse = false, startColor = 'var(--motif-flame-core)', endColor = 'var(--accent)' } = options;
  const doc = container.ownerDocument;
  ensureEffectStyles(doc);
  const animated = !reducedMotion();

  const position = getComputedStyle(container).position;
  const placed = position !== '' && position !== 'static';
  if (!placed) container.style.position = 'relative';

  const node = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] => {
    const el = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };

  const svg = node('svg', { class: 'fx-layer fx-beam', 'aria-hidden': 'true', focusable: 'false' });
  const base = node('path', { class: animated ? 'fx-beam-base' : 'fx-beam-base fx-beam-still' });
  svg.append(base);
  let pulse: SVGPathElement | undefined;
  let gradient: SVGLinearGradientElement | undefined;
  let axis: BeamPath['axis'] | undefined;

  if (animated) {
    const id = `fx-beam-${++uid}`;
    const defs = node('defs');
    gradient = node('linearGradient', { id, class: 'fx-beam-gradient', gradientUnits: 'userSpaceOnUse' });
    const stops: [string, string, string?][] = [
      [startColor, '0', '0%'],
      [startColor, '1', '0%'],
      [endColor, '1', '32.5%'],
      [endColor, '0', '100%'],
    ];
    for (const [colour, opacity, offset] of stops) {
      const stop = node('stop', { 'stop-opacity': opacity, offset: offset ?? '0%', style: `stop-color: ${colour}` });
      gradient.append(stop);
    }
    defs.append(gradient);
    pulse = node('path', { class: 'fx-beam-pulse', stroke: `url(#${id})` });
    svg.append(defs, pulse);
  }

  /** Points the gradient along the path's axis and animates its two ends. */
  const aim = (next: BeamPath['axis']): void => {
    if (!gradient || next === axis) return;
    axis = next;
    for (const old of gradient.querySelectorAll('animate')) old.remove();
    const [a, b] = next === 'horizontal' ? (['x1', 'x2'] as const) : (['y1', 'y2'] as const);
    const [o1, o2] = next === 'horizontal' ? (['y1', 'y2'] as const) : (['x1', 'x2'] as const);
    gradient.setAttribute(o1, '0%');
    gradient.setAttribute(o2, '0%');
    const values: [string, string][] = reverse ? [['90%', '-10%'], ['100%', '0%']] : [['10%', '110%'], ['0%', '100%']];
    [a, b].forEach((name, i) => {
      const [fromValue, toValue] = values[i] as [string, string];
      gradient?.setAttribute(name, fromValue);
      gradient?.append(node('animate', { attributeName: name, values: `${fromValue};${toValue}`, dur: `${duration}ms`, begin: `${delay}ms`, repeatCount: 'indefinite', calcMode: 'linear' }));
    });
  };

  const relative = (el: Element, origin: DOMRect): Box => {
    const r = el.getBoundingClientRect();
    return { x: r.left - origin.left, y: r.top - origin.top, width: r.width, height: r.height };
  };

  let live = true;
  const refresh = (): void => {
    if (!live) return;
    const origin = container.getBoundingClientRect();
    const path = beamPath(relative(from, origin), relative(to, origin), { ...options, curvature: options.curvature ?? 40 });
    svg.setAttribute('viewBox', `0 0 ${round(origin.width)} ${round(origin.height)}`);
    base.setAttribute('d', path.d);
    pulse?.setAttribute('d', path.d);
    aim(path.axis);
  };

  container.append(svg);
  refresh();

  const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(() => refresh()) : undefined;
  for (const el of [container, from, to]) watcher?.observe(el);
  const onResize = (): void => refresh();
  window.addEventListener('resize', onResize);

  return {
    refresh,
    stop() {
      if (!live) return;
      live = false;
      watcher?.disconnect();
      window.removeEventListener('resize', onResize);
      svg.remove();
      if (!placed) container.style.position = '';
    },
  };
}
