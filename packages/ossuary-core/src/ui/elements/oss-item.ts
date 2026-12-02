// <oss-item variant="card|row" href?>: one item as a single link, driven by its primary lifespan.
import type { Evaluation, LifespanEvaluation, Now } from '../../engine/evaluate';
import type { BoneSpec } from '../../schema/bone-spec';
import type { Item } from '../../schema/item';
import { accessibleName, formatCountdown, shortDay } from '../countdown';
import { toneGlyph } from '../glyphs';
import { shortLine, titleOf } from '../item-text';
import { quantise } from '../motifs/index';
import { OssElement, define, h, svg } from './base';
import './oss-decay';
import './oss-pill';
import { toneCss } from './oss-pill';

/** Two strands of smoke (or spirit) that rise from the motif while a card gutters out. Drawn in code, no asset. */
const WISP =
  '<svg class="wisp" viewBox="0 0 40 80" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
  '<path d="M20 80c-5-8 5-13 1-21s-8-12-1-20 8-13 1-21-5-9 0-15"/>' +
  '<path d="M21 77c4-7-4-12 0-19s7-11 0-19-6-10 0-17"/></svg>';

export class OssItem extends OssElement {
  static observedAttributes = ['variant', 'href', 'flag'];
  static override styles = `
:host { display: block; min-width: 0; }
${toneCss}
.motif-candle { --motif-light: var(--motif-flame); }
.motif-ghost { --motif-light: var(--motif-spirit); }
.motif-hourglass { --motif-light: var(--accent); }
.item { --life: 1; position: relative; display: grid; color: inherit; text-decoration: none; min-width: 0; -webkit-tap-highlight-color: transparent; }
.card {
  grid-template-columns: auto 1fr auto; grid-template-areas: "decay count pill" "decay date date" "title title title" "meta meta meta" "others others others";
  column-gap: var(--s-4); row-gap: 0; align-items: start; min-height: 168px; padding: calc(var(--s-6) - 1.5px);
  /* Ghost fade: the slab loses substance with the life left. Text sits on solid pairs, so contrast holds. */
  /* Light from the motif (a candle's warmth, a ghost's pallor) pools behind it, dimmer as life runs out. */
  background:
    radial-gradient(circle at 48px 64px, color-mix(in srgb, var(--motif-light) calc(var(--atmosphere) * (6% + 14% * var(--life))), transparent), transparent 150px),
    color-mix(in srgb, var(--surface) calc(40% + 60% * var(--life)), transparent);
  border: 1.5px solid transparent; border-radius: var(--r-lg); box-shadow: var(--shadow-1);
  transition: transform var(--dur-2) var(--ease-out), box-shadow var(--dur-2) var(--ease-out);
}
.card:hover { transform: translateY(-2px); box-shadow: var(--shadow-2); }
/* Glow near death: amber when soon, a slowly breathing ember when urgent (the glow layer breathes, never the motif). */
.card.tone-soon { box-shadow: var(--shadow-1), 0 0 0 1px var(--glow-soon), 0 0 28px -6px var(--glow-soon); }
.card.tone-urgent { box-shadow: var(--shadow-1), 0 0 0 1px var(--glow-urgent); }
.card.tone-urgent::after, .row.tone-urgent::after {
  content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  box-shadow: 0 0 40px -4px var(--glow-urgent), inset 0 0 28px -10px var(--glow-urgent);
  animation: ember 2.8s var(--ease-in-out) infinite alternate;
}
@keyframes ember { from { opacity: .55; } to { opacity: 1; } }
/* Dead: a ghost of a card. No slab: a brighter dashed outline (--text-3, 4.5:1 on the canvas) round a faint milky body
   (3%: at 6% --text-3 words fell to 4.39:1 in light), a faded grey motif and the dead pill. */
.card.ghost { background: color-mix(in srgb, var(--text-3) 3%, transparent); box-shadow: none; border-color: var(--text-3); border-style: dashed; }
.ghost oss-decay { opacity: .55; filter: grayscale(1); }
.ghost .value { color: var(--text); } /* only the motif fades; the words stay full strength */
/* First load: cards rise in one after another, and the dead fade from a slab to their ghost. */
.enter { animation: arrive .5s var(--ease-out) both; animation-delay: var(--enter-delay, 0ms); }
.card.enter.ghost { animation: arrive .5s var(--ease-out) both, to-ghost 1.4s var(--ease-out) both; animation-delay: var(--enter-delay, 0ms), calc(var(--enter-delay, 0ms) + 400ms); }
@keyframes arrive { from { transform: translateY(8px); } } /* moves, never dims the words */
@keyframes to-ghost { from { background-color: var(--surface); border-color: transparent; box-shadow: var(--shadow-1); } }
/* The gutter (DESIGN.md section 5): a card that has just died takes its last breath, once. The motif light flickers
   with the last flame and goes out, the ember glow fades, a wisp rises from the motif, then the slab drains to the
   ghost outline and the motif greys. Only decoration moves: no word on the card changes colour or opacity, so the
   end state is the still ghost card and its AA pairs. Each from-state is given, so no animation means the still card. */
/* Where the motif's light sits (the flame, the spirit's head, the glass), measured from the top of the motif. */
.motif-candle { --wisp-y: 50px; }
.motif-ghost { --wisp-y: 20px; }
.motif-hourglass { --wisp-y: 32px; }
.card { --wisp-x: calc(var(--s-6) - 1.5px + 24px); --wisp-top: calc(var(--s-6) - 1.5px + var(--wisp-y)); --wisp-w: 40px; }
.row { --wisp-x: calc(var(--s-4) + 16px); --wisp-top: calc(50% - 20px + var(--wisp-y) * .625); --wisp-w: 26px; }
.gutter::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0;
  background: radial-gradient(circle at var(--wisp-x) var(--wisp-top), color-mix(in srgb, var(--motif-light) calc(var(--atmosphere) * 32%), transparent), transparent 130px);
  animation: gutter-flare 1.5s var(--ease-out) both;
}
.card.gutter::after {
  content: ""; position: absolute; inset: -1.5px; border-radius: inherit; pointer-events: none; opacity: 0;
  box-shadow: 0 0 0 1px var(--glow-urgent), 0 0 40px -4px var(--glow-urgent), inset 0 0 28px -10px var(--glow-urgent);
  animation: gutter-embers 1.7s var(--ease-out) both;
}
.card.gutter { animation: gutter-drain 1.5s 1.15s var(--ease-in-out) both; }
.row.gutter { animation: gutter-bar 1.6s .9s var(--ease-in-out) both; }
.gutter oss-decay { animation: gutter-grey 1.3s 1.25s var(--ease-in-out) both; }
/* The wisp rises from the flame to just under the top edge of the card, never over the words or the group heading. */
.wisp {
  position: absolute; left: calc(var(--wisp-x) - var(--wisp-w) / 2); top: 4px;
  width: var(--wisp-w); height: calc(var(--wisp-top) - 4px); overflow: visible; pointer-events: none; opacity: 0;
  transform-origin: 50% 100%; filter: blur(.7px);
  /* Smoke thins as it rises: full at the source, gone at the top. */
  mask-image: linear-gradient(to top, #000 30%, transparent 100%);
  animation: gutter-wisp 2.6s 1.05s var(--ease-out) both;
}
.wisp path {
  fill: none; stroke: var(--text-3); stroke-linecap: round; stroke-width: 3; vector-effect: non-scaling-stroke;
  stroke-dasharray: 40 200; animation: gutter-trail 2.6s 1.05s var(--ease-out) both;
}
.wisp path + path { stroke-width: 1.75; animation-delay: 1.25s; }
/* Off screen the gutter waits on its first frame (see #holdUntilSeen). */
.held, .held::before, .held::after, .held oss-decay, .held .wisp, .held .wisp path { animation-play-state: paused; }
@keyframes gutter-flare { from { opacity: .6; } 12% { opacity: 1; } 26% { opacity: .45; } 38% { opacity: .8; } 54% { opacity: .3; } 66% { opacity: .5; } to { opacity: 0; } }
@keyframes gutter-embers { from, 14% { opacity: 1; } 30% { opacity: .6; } 42% { opacity: .9; } to { opacity: 0; } }
@keyframes gutter-drain { from { background-color: color-mix(in srgb, var(--surface) 60%, transparent); border-color: transparent; box-shadow: var(--shadow-1); } }
@keyframes gutter-bar { from { box-shadow: inset 3px 0 0 var(--tone-urgent-fg); background-color: color-mix(in srgb, var(--glow-urgent) 35%, transparent); } }
@keyframes gutter-grey { from { opacity: 1; filter: grayscale(0); } }
@keyframes gutter-wisp { from { opacity: 0; transform: translateY(6px) scale(.8, .9); } 16% { opacity: .8; } 60% { opacity: .5; } to { opacity: 0; transform: translate(4px, -4px) scale(1.3, 1); } }
@keyframes gutter-trail { from { stroke-dashoffset: 40; } to { stroke-dashoffset: -100; } }
.card:active { transform: scale(.99); }
.card oss-decay { grid-area: decay; }
.card .count { grid-area: count; align-self: end; }
.card oss-pill { grid-area: pill; }
.meta oss-pill.flag { grid-area: auto; display: inline-flex; margin-inline-start: var(--s-2); vertical-align: middle; }
.card .date { grid-area: date; font: var(--t-caption); color: var(--text-3); margin-top: var(--s-1); }
.card .title { grid-area: title; margin-top: var(--s-4); }
.card .meta { grid-area: meta; }
.card .others { grid-area: others; }
.count { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.value { font: var(--t-num-l); font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }
.unit { font: var(--t-caption); color: var(--text-2); }
.title { font: var(--t-heading); color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta { font: var(--t-caption); color: var(--text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lifespan { color: var(--text-2); font-weight: 600; }
.others { list-style: none; margin: var(--s-3) 0 0; padding: var(--s-3) 0 0; border-top: 1px solid var(--line); display: grid; gap: var(--s-1); }
.other { display: flex; align-items: center; gap: var(--s-2); font: var(--t-caption); color: var(--text-2); min-width: 0; white-space: nowrap; }
.other .label { color: var(--text); font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.other .when { flex: none; font-variant-numeric: tabular-nums; }
.stage { flex: none; display: inline-flex; align-items: center; gap: 4px; color: var(--tone-fg); font-weight: 600; margin-left: auto; }
.stage svg { width: 14px; height: 14px; }
.row {
  grid-template-columns: auto 1fr auto; grid-template-areas: "decay mid count" "decay others others";
  align-items: center; column-gap: var(--s-3); row-gap: 0; min-height: 76px; padding: var(--s-3) var(--s-4);
  transition: background-color var(--dur-2) var(--ease-out);
}
.row:hover { background: var(--surface-sunken); }
.row.tone-soon { box-shadow: inset 3px 0 0 var(--tone-soon-fg); }
.row.tone-urgent { box-shadow: inset 3px 0 0 var(--tone-urgent-fg); background: linear-gradient(90deg, var(--glow-urgent), transparent 45%); }
.row.tone-urgent::after { box-shadow: inset 0 0 24px -12px var(--glow-urgent); }
.row:active { transform: scale(.99); }
.row oss-decay { grid-area: decay; }
.row .mid { grid-area: mid; display: grid; gap: 2px; min-width: 0; }
.row .count { grid-area: count; flex-direction: column; align-items: flex-end; gap: 0; }
.row .value { font: var(--t-num-m); }
/* Phone rows: a long name wraps onto a second line instead of being cut off. */
.row .title { white-space: normal; overflow-wrap: anywhere; }
/* The other lifespans run under the name and the number, so a long label and "330 days ago" stay on one line. */
.row .others { grid-area: others; border: 0; margin: var(--s-1) 0 0; padding: 0; min-width: 0; }
a:focus-visible { outline: var(--focus); outline-offset: 2px; }
.row:focus-visible { outline-offset: -3px; border-radius: var(--r-md); }
@media (max-width: 899px) { .card { padding: var(--s-4); --wisp-x: calc(var(--s-4) + 24px); --wisp-top: calc(var(--s-4) + var(--wisp-y)); } }
`;

  #spec?: BoneSpec;
  #evaluation?: Evaluation;
  #values?: Item;
  #now: Now = { day: '1970-01-01' };

  get spec() {
    return this.#spec;
  }
  set spec(v: BoneSpec | undefined) {
    this.#spec = v;
    this.update();
  }
  get evaluation() {
    return this.#evaluation;
  }
  set evaluation(v: Evaluation | undefined) {
    this.#evaluation = v;
    this.update();
  }
  get values() {
    return this.#values;
  }
  set values(v: Item | undefined) {
    this.#values = v;
    this.update();
  }
  get now() {
    return this.#now;
  }
  set now(v: Now) {
    this.#now = v;
    this.update();
  }

  override focus(options?: FocusOptions): void {
    this.root.querySelector('a')?.focus(options);
  }

  protected render(): void {
    const spec = this.#spec;
    const e = this.#evaluation;
    const values = this.#values;
    const primary = e?.lifespans[e.primaryIndex];
    if (!spec || !e || !values || !primary) {
      this.root.replaceChildren();
      return;
    }
    const now = this.#now;
    const row = this.getAttribute('variant') === 'row';
    const dead = primary.stage.tone === 'dead';
    const c = formatCountdown(primary, now);
    const title = titleOf(spec, values);
    const several = e.lifespans.length > 1;

    const count = h('span', { class: 'count', 'aria-hidden': 'true' }, h('span', { class: 'value' }, c.value), c.unit && h('span', { class: 'unit' }, c.unit));
    // The list marks its items on first load only; the mark is used once, so later renders are static.
    const enter = this.hasAttribute('entering');
    this.removeAttribute('entering');
    // The list marks a card that has just died (DESIGN.md section 5, the gutter); only a dead card can take it.
    const gutter = dead && this.hasAttribute('dying');
    const decay = h('oss-decay', { motif: spec.theme?.motif ?? 'hourglass', fraction: primary.fraction, tone: primary.stage.tone, size: row ? 's' : 'm', enter, gutter });
    const time = h('time', { datetime: primary.expiresAt, class: row ? 'sr-only' : null }, shortDay(primary.expiresAt, now));
    const others = several
      ? h(
          'ul',
          { class: 'others' },
          e.lifespans.filter((_, i) => i !== e.primaryIndex).map((l) => this.#otherLine(l, now)),
        )
      : null;
    const flag = this.getAttribute('flag')?.trim();
    const flagPill = flag ? h('oss-pill', { class: 'flag', tone: 'urgent', label: flag }) : null;
    const titleEl = h('span', { class: 'title' }, title);
    // The flag rides on the meta line, so the title stays the item's name alone.
    const meta = h('span', { class: 'meta' }, shortLine(spec, values, now), flagPill);

    const link = h('a', {
      class: `item ${row ? 'row' : 'card'} motif-${spec.theme?.motif ?? 'hourglass'} tone-${primary.stage.tone}${dead ? ' dead ghost' : ''}${enter ? ' enter' : ''}${gutter ? ' gutter' : ''}`,
      href: this.getAttribute('href') ?? '#',
    });
    link.style.setProperty('--life', String(quantise(primary.fraction)));
    if (row) link.append(decay, h('span', { class: 'mid' }, titleEl, meta), count, ...(others ? [others] : []), time);
    else {
      // With several lifespans the primary countdown names its lifespan beside the date.
      const date = h('span', { class: 'date' }, time, several && ' · ', several && h('span', { class: 'lifespan' }, primary.label));
      link.append(decay, count, h('oss-pill', { tone: primary.stage.tone, label: primary.stage.label }), date, titleEl, meta);
      if (others) link.append(others);
    }
    // A candle leaves a wisp of smoke; a ghost's spirit and a toppling glass are drawn by the motif itself.
    if (gutter && spec.theme?.motif === 'candle') link.append(svg(WISP));
    // The link is named from its content: one plain sentence for screen readers, and the visible parts (the same
    // facts) for the eye only. No aria-label, so the name never contradicts the text inside (WCAG 2.5.3).
    for (const part of Array.from(link.children)) part.setAttribute('aria-hidden', 'true');
    link.append(h('span', { class: 'sr-only said' }, `${accessibleName(title, e, now)}${flag ? ` ${flag}.` : ''}`));
    this.root.replaceChildren(link);
    this.#holdUntilSeen(gutter ? link : undefined, decay);
  }

  #seen?: IntersectionObserver;

  /**
   * The dead sink to the bottom of the list, often below the fold. The gutter waits on its first frame (`held`
   * pauses every part) until most of the card is on screen, then plays, so the death is seen rather than missed.
   */
  #holdUntilSeen(link: HTMLElement | undefined, decay: HTMLElement): void {
    this.#seen?.disconnect();
    this.#seen = undefined;
    if (!link || typeof IntersectionObserver !== 'function') return;
    link.classList.add('held');
    decay.setAttribute('held', '');
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((x) => x.isIntersecting && x.intersectionRatio >= 0.6)) return;
        link.classList.remove('held');
        decay.removeAttribute('held');
        seen.disconnect();
      },
      // The phone tab bar covers the bottom of the screen, so a card behind it does not count as seen.
      { threshold: [0.6, 1], rootMargin: '0px 0px -96px 0px' },
    );
    seen.observe(link);
    this.#seen = seen;
  }

  disconnectedCallback(): void {
    this.#seen?.disconnect();
  }

  #otherLine(l: LifespanEvaluation, now: Now): HTMLLIElement {
    return h(
      'li',
      { class: `other tone-${l.stage.tone}` },
      h('span', { class: 'label' }, l.label),
      h('span', { class: 'when' }, formatCountdown(l, now).text),
      h('span', { class: 'stage' }, svg(toneGlyph(l.stage.tone)), h('span', {}, l.stage.label)),
    );
  }
}

define('oss-item', OssItem);

declare global {
  interface HTMLElementTagNameMap {
    'oss-item': OssItem;
  }
}
