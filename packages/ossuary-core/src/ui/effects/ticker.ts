// Ported from Magic UI NumberTicker (https://magicui.design, MIT, (c) Magic UI) to plain TypeScript and CSS.
import { OssElement, define, h } from '../elements/base';
import { cancelFrame, inView, reducedMotion, requestFrame } from './motion';

/** Magic UI springs from 0 with damping 60 and stiffness 100 (mass 1): overdamped, so it never overshoots. */
const DAMPING = 60;
const STIFFNESS = 100;
/** The spring is run for this many seconds and stretched over the element's duration. */
const SPAN = 3.5;

const root = Math.sqrt(DAMPING * DAMPING - 4 * STIFFNESS);
const r1 = (-DAMPING + root) / 2;
const r2 = (-DAMPING - root) / 2;
/** Position of the spring after `seconds`, from rest at 0 towards 1, in closed form. */
const spring = (seconds: number): number => 1 - (r2 * Math.exp(r1 * seconds) - r1 * Math.exp(r2 * seconds)) / (r2 - r1);
const settled = spring(SPAN);

/** The spring as an easing: 0 at 0, 1 at 1, rising only, never outside 0..1. Pure. */
export function springEase(t: number): number {
  if (!(t > 0)) return 0;
  if (t >= 1) return 1;
  const v = spring(t * SPAN) / settled;
  return Math.min(1, Math.max(0, Math.round(v * 1e9) / 1e9));
}

const decimalsOf = (text: string | null): number => Math.min(6, /\.(\d+)$/.exec((text ?? '').trim())?.[1]?.length ?? 0);
const number = (text: string | null, fallback: number): number => {
  const n = Number(text);
  return text !== null && text.trim() !== '' && Number.isFinite(n) ? n : fallback;
};

/**
 * `<oss-ticker value="3652" start="0" duration="1000">` counts a number up with a spring when it is on screen.
 * The final value is visually hidden text from the first frame, and the moving digits are `aria-hidden`,
 * so a screen reader never reads a partial number. Fires `oss-ticker-end` once, when the count lands.
 */
export class OssTicker extends OssElement {
  static observedAttributes = ['value', 'start', 'duration'];
  static override styles = `
:host { display: inline; font-variant-numeric: tabular-nums; }
`;

  private frame: number | null = null;
  private cancelWatch: (() => void) | null = null;
  private run = 0;

  private format(n: number): string {
    const decimals = decimalsOf(this.getAttribute('value'));
    return new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
  }

  protected render(): void {
    this.halt();
    const target = number(this.getAttribute('value'), 0);
    const start = number(this.getAttribute('start'), 0);
    const duration = Math.max(1, number(this.getAttribute('duration'), 1000));
    const still = reducedMotion();
    const moving = h('span', { class: 'num', 'aria-hidden': 'true' }, this.format(still ? target : start));
    this.root.replaceChildren(h('span', { class: 'sr-only' }, this.format(target)), moving);

    const run = ++this.run;
    const finish = (): void => {
      moving.textContent = this.format(target);
      if (run === this.run) this.emit('oss-ticker-end', { value: target });
    };
    if (still) {
      queueMicrotask(finish);
      return;
    }
    const lo = Math.min(start, target);
    const hi = Math.max(start, target);
    let t0: number | null = null;
    const tick = (time: number): void => {
      this.frame = null;
      t0 ??= time;
      const p = (time - t0) / duration;
      if (p >= 1) return finish();
      const shown = Math.min(hi, Math.max(lo, start + (target - start) * springEase(p)));
      moving.textContent = this.format(shown);
      this.frame = requestFrame(tick);
    };
    this.cancelWatch = inView(this, () => {
      this.cancelWatch = null;
      this.frame = requestFrame(tick);
    });
  }

  private halt(): void {
    this.run++;
    this.cancelWatch?.();
    this.cancelWatch = null;
    cancelFrame(this.frame);
    this.frame = null;
  }

  disconnectedCallback(): void {
    this.halt();
  }
}

define('oss-ticker', OssTicker);

declare global {
  interface HTMLElementTagNameMap {
    'oss-ticker': OssTicker;
  }
}
