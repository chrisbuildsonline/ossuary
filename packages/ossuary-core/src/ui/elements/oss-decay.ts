// <oss-decay motif fraction tone size idle?>: the procedural decay visual. Always aria-hidden; text nearby says the same.
import { reducedMotion } from '../haunt';
import { FULL_WAX, waxHeight } from '../motifs/candle';
import { type Motif, type MotifSize, motifSizes, motifSvg } from '../motifs/index';
import { quantise } from '../motifs/shared';
import { OssElement, define, svg } from './base';
import { asTone } from './oss-pill';

const motifs: readonly Motif[] = ['hourglass', 'candle', 'ghost'];
export const asMotif = (v: string | null | undefined): Motif => (motifs.includes(v as Motif) ? (v as Motif) : 'hourglass');
const asSize = (v: string | null): MotifSize => (v && v in motifSizes ? (v as MotifSize) : 'm');

/** Paint for the motif parts, shared with the empty-state art. */
export const motifCss = `
.motif * { stroke-linecap: round; stroke-linejoin: round; transition: all var(--dur-4) var(--ease-out); }
.wax, .drip { fill: var(--motif-wax); stroke: var(--motif-ink); stroke-width: 2.5; }
.dish { fill: var(--motif-dish); stroke: var(--motif-ink); stroke-width: 2.5; }
.pool { fill: var(--motif-wax); stroke: var(--motif-ink); stroke-width: 1.5; }
.burnt { fill: none; stroke: var(--line-strong); stroke-width: 1.75; stroke-dasharray: 3 4; }
.wick { fill: var(--motif-ink); }
.halo { fill: var(--motif-flame); opacity: var(--halo); filter: blur(4px); }
.flame-outer { fill: var(--motif-flame); }
.flame-inner { fill: var(--motif-flame-core); }
.smoke { fill: none; stroke: var(--text-3); stroke-width: 2; }
.body { fill: var(--motif-spirit); stroke: var(--motif-spirit-line); stroke-width: 2.5; filter: drop-shadow(0 0 5px var(--spirit-glow)); }
.eye { fill: var(--motif-ink); }
.lid { fill: none; stroke: var(--motif-ink); stroke-width: 2; }
.glass { fill: var(--surface); stroke: var(--text); stroke-width: 2.5; }
.sand { fill: var(--accent-tint); stroke: var(--accent); stroke-width: 1.5; }
.stream { stroke: var(--accent); stroke-width: 1.5; }
.cap { fill: var(--text); }
`;

export class OssDecay extends OssElement {
  static observedAttributes = ['motif', 'fraction', 'tone', 'size'];
  static override styles = `
:host { display: inline-flex; flex: none; line-height: 0; }
svg { overflow: visible; }
${motifCss}
:host([idle]) .flame path { transform-box: fill-box; transform-origin: 50% 100%; animation: sway 1.8s var(--ease-in-out) infinite alternate; }
:host([idle]) .tone-urgent .flame path { animation: flicker .9s var(--ease-in-out) infinite; }
:host([idle]) .float { animation: float 3.2s var(--ease-in-out) infinite alternate; }
@keyframes sway { from { transform: scaleY(1) skewX(-2deg); } to { transform: scaleY(.93) skewX(2deg); } }
@keyframes flicker { 0% { transform: scaleY(1); } 40% { transform: scaleY(.9) skewX(2deg); } 70% { transform: scaleY(.96) skewX(-2deg); } 100% { transform: scaleY(1); } }
@keyframes float { from { transform: translateY(0); } to { transform: translateY(-3px); } }
/* First load (DESIGN.md section 5): the candle burns down from full to its height, the ghost fades from full to its
   opacity. Only the from-state is given, so every animation ends on the static drawing. */
:host([enter]) .wax { animation: burn 1.2s var(--ease-out) both; animation-delay: var(--enter-delay, 0ms); }
:host([enter]) .flame-rise { animation: rise 1.2s var(--ease-out) both; animation-delay: var(--enter-delay, 0ms); }
:host([enter]) .drip, :host([enter]) .pool, :host([enter]) .burnt { animation: late 1.2s var(--ease-out) both; animation-delay: var(--enter-delay, 0ms); }
:host([enter]) .body { animation: haunt 1.4s var(--ease-out) both; animation-delay: var(--enter-delay, 0ms); }
@keyframes burn { from { y: 18px; height: ${FULL_WAX}px; } }
@keyframes rise { from { transform: translateY(calc(-1px * var(--burn-dy, 0))); } }
@keyframes late { from, 70% { opacity: 0; } }
@keyframes haunt { from { fill-opacity: 1; stroke-opacity: 1; } }
/* The gutter (DESIGN.md section 5): a motif that has just died takes its last breath once. The extra parts are
   hidden at rest, so with no animation (reduced motion) only the still dead drawing is left. Candle: the last flame
   flares, gutters in three dips and goes out, the wick glows and cools, then the smoke curls draw upward. */
.last-flame, .last-ember, .last-spirit { opacity: 0; }
.last-ember { fill: var(--motif-flame); }
.last-flame .halo { opacity: calc(var(--halo) * 2.2); }
:host([held]), :host([held]) * { animation-play-state: paused !important; }
:host([gutter]) .last-flame { animation: gutter-out 1.5s linear both; }
:host([gutter]) .last-flame .flame path { transform-box: fill-box; transform-origin: 50% 100%; animation: gutter-flame 1.5s var(--ease-out) both; }
:host([gutter]) .last-flame .halo { transform-box: fill-box; transform-origin: 50% 50%; animation: gutter-halo 1.5s var(--ease-out) both; }
:host([gutter]) .last-ember { animation: gutter-ember 1.6s 1s var(--ease-out) both; }
:host([gutter]) .smoke { stroke-dasharray: 40; animation: gutter-curl 1.6s 1.25s var(--ease-out) both; }
:host([gutter]) .smoke + .smoke { animation-delay: 1.4s; }
:host([gutter]) .smoke + .smoke + .smoke { animation-delay: 1.55s; }
@keyframes gutter-out { from, 82% { opacity: 1; } to { opacity: 0; } }
@keyframes gutter-flame {
  0% { transform: scale(1, 1); }
  12% { transform: scale(.9, 1.22); }
  26% { transform: scale(1, .6); }
  38% { transform: scale(.92, .92) skewX(3deg); }
  54% { transform: scale(.82, .38) skewX(-4deg); }
  66% { transform: scale(.78, .6) skewX(2deg); }
  82% { transform: scale(.55, .18); }
  100% { transform: scale(.2, 0); }
}
@keyframes gutter-halo { 12% { transform: scale(1.45); } 26% { transform: scale(.9); } 38% { transform: scale(1.1); } to { transform: scale(.1); } }
@keyframes gutter-ember { from { opacity: 0; } 12% { opacity: 1; } to { opacity: 0; } }
@keyframes gutter-curl { from { stroke-dashoffset: 40; opacity: 0; transform: translateY(5px); } 30% { opacity: 1; } }
/* Ghost: the spirit lifts out of its dotted outline and thins into the stone. */
:host([gutter]) .last-spirit { transform-box: fill-box; transform-origin: 50% 100%; animation: gutter-spirit 2.2s var(--ease-in-out) both; }
:host([gutter]) .motif-ghost .float .body { animation: gutter-shell 2.2s var(--ease-out) both; }
@keyframes gutter-spirit {
  from { opacity: 1; transform: translateY(0); }
  20% { opacity: 1; transform: translateY(-3px); }
  70% { opacity: .6; transform: translateY(-22px) scale(.94, 1.06); }
  to { opacity: 0; transform: translateY(-34px) scale(.9, 1.1); }
}
@keyframes gutter-shell { from, 25% { stroke-opacity: 0; } }
/* Hourglass: the glass topples onto its side, turning in place, with a small settle. */
:host([gutter]) .motif-hourglass { transform-origin: 50% 50%; animation: gutter-topple 1s .35s var(--ease-settle) both; }
@keyframes gutter-topple { from { transform: rotate(-90deg); } }
/* Hourglass sand. Grains fall through the neck on hover and idle. On first load the sand drains from full to its
   fraction (same timing and stagger as the candle). A press turns the glass over and replays the drain from full. A dead
   glass lies still. Only the from-state is given, so every animation ends on the static drawing. */
.sand { transform-box: fill-box; transform-origin: 50% 100%; }
.grains { opacity: 0; }
.grains.up, :host([turned]) .grains.down { display: none; }
:host([turned]) .grains.up { display: inline; }
.grain { fill: var(--accent); }
:host([idle]) .grains, :host(:hover) .grains { opacity: 1; }
:host([idle]) .grain, :host(:hover) .grain { animation: grain 1.2s var(--ease-in-out) infinite; }
.grain:nth-child(2) { animation-delay: .4s !important; }
.grain:nth-child(3) { animation-delay: .8s !important; }
:host([enter]) .sand.top { animation: drain-top 1.2s var(--ease-out) both; animation-delay: var(--enter-delay, 0ms); }
:host([enter]) .sand.bottom { animation: drain-bottom 1.2s var(--ease-out) both; animation-delay: var(--enter-delay, 0ms); }
:host([drain]) .sand.top { animation: drain-top 1.2s var(--ease-out) both; animation-delay: 0ms; }
:host([drain]) .sand.bottom { animation: drain-bottom 1.2s var(--ease-out) both; animation-delay: 0ms; }
.tone-dead .sand { animation: none !important; }
.motif-hourglass { transition: transform var(--dur-4) var(--ease-in-out); }
:host([turned]) .motif-hourglass { transform-origin: 50% 50%; transform: rotate(180deg); }
@keyframes grain { from { transform: translateY(0); opacity: 0; } 15% { opacity: 1; } to { transform: translateY(var(--fall, 12px)); opacity: 0; } }
@keyframes drain-top { from { transform: scaleY(var(--drain-top, 1)); } }
@keyframes drain-bottom { from { transform: scaleY(0); } }
`;

  override connectedCallback(): void {
    this.setAttribute('aria-hidden', 'true');
    this.addEventListener('pointerup', this.press);
    super.connectedCallback();
  }

  disconnectedCallback(): void {
    this.removeEventListener('pointerup', this.press);
  }

  /** A press (pointer or touch) turns a live hourglass over and replays its drain from full. It changes no value. */
  private press = (): void => {
    if (this.motif !== 'hourglass' || asTone(this.tone) === 'dead' || reducedMotion()) return;
    this.toggleAttribute('turned');
    this.removeAttribute('drain');
    void this.offsetWidth; // restart the animation
    this.setAttribute('drain', '');
  };

  get motif(): Motif {
    return asMotif(this.getAttribute('motif'));
  }
  set motif(v: string) {
    this.setAttribute('motif', v);
  }
  get fraction(): number {
    return Number(this.getAttribute('fraction') ?? 1);
  }
  set fraction(v: number) {
    this.setAttribute('fraction', String(v));
  }
  get tone(): string {
    return asTone(this.getAttribute('tone'));
  }
  set tone(v: string) {
    this.setAttribute('tone', v);
  }

  protected render(): void {
    const tone = asTone(this.tone);
    // How far the flame drops while the candle burns down on first load, in view box units.
    this.style.setProperty('--burn-dy', String(FULL_WAX - waxHeight(this.fraction, tone)));
    // How far the hourglass sand drains on first load: the top sand starts at full, 1 / fraction times its height.
    if (this.motif === 'hourglass' && !reducedMotion()) this.style.setProperty('--drain-top', String(1 / Math.max(quantise(this.fraction), 0.05)));
    else this.style.removeProperty('--drain-top');
    const gutter = this.hasAttribute('gutter') && tone === 'dead';
    this.root.replaceChildren(svg(motifSvg(this.motif, this.fraction, tone, asSize(this.getAttribute('size')), gutter)));
  }
}

define('oss-decay', OssDecay);

declare global {
  interface HTMLElementTagNameMap {
    'oss-decay': OssDecay;
  }
}
