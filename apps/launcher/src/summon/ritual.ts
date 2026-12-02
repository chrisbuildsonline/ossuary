// The ritual: when "Raise it" is pressed with a valid spec, bones fly out of the JSON and snap into an app frame, three real
// checks tick in order, and the real app loads in the frame. Every meaning is in words, so a screen reader and the reduced-motion
// run get the same result: the finished frame and the three ticked checks at once, with nothing moving.
// The checks themselves are checks.ts; this file is the choreography and the list that shows them.
import { type Now } from '../../../../packages/ossuary-core/src/engine/index.ts';
import { type BoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { h, svg } from '../../../../packages/ossuary-core/src/ui/elements/base.ts';
import '../../../../packages/ossuary-core/src/ui/elements/oss-note.ts';
import { type Box, type Effect, animateEl, borderBeam, createBeam } from '../../../../packages/ossuary-core/src/ui/effects/index.ts';
import { glyph, toneGlyph } from '../../../../packages/ossuary-core/src/ui/glyphs.ts';
import { applyTheme } from '../../../../packages/ossuary-core/src/ui/theme.ts';
import domainWords from '../../../../scripts/domain-words.json';
import { waitForApp } from './app-ready';
import { type CheckResult, checkBoundary, checkEngine, checkSpecValid, coreMentions } from './checks';
import { type Finale, chipFrom, chipSize, clearOfBox, keepInside, planChips, startFinale } from './finale';
import { type SaveResult, saveSpec } from './saved';
import type { SummonParts } from './summon';

/** The three checks, in the order they tick. */
export type CheckKey = 'valid' | 'boundary' | 'engine';

/** Where the ritual spends its time, in ms. The flight, the frame and three ticks come to 3.35 s, under the 4 s of requirement 5.4. */
export const RITUAL_TIMINGS = { fly: 1600, frame: 400, tick: 450 } as const;
/** One bone starts this long after the one before it, and flies for the rest of `fly`. */
const STAGGER = 80;
/** A chip flies for this long, and each chip starts this long after the one before it: the last lands at 1.1 s, inside the 1.6 s flight. */
const CHIP_FLIGHT = 700;
const CHIP_STAGGER = 100;
/** The flying bone glyph, in px: large enough to follow across a desktop page. */
const BONE_SIZE = 44;
const BONES = 12;
/** Which slot each bone lands in: the top bar, the headline, the two cards and the pill. */
const SLOT_OF = [0, 0, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4] as const;

export interface RitualDeps {
  /** The page's clock, as the engine's `Now`. Nothing in the ritual reads the time itself. */
  now(): Now;
  /** The core sources and the domain words the boundary check reads. Default: the bundled ones, loaded on the first raise. */
  sources?: Readonly<Record<string, string>>;
  words?: readonly string[];
  /** True under prefers-reduced-motion. Default: the media query. */
  reduced?(): boolean;
  sleep?(ms: number): Promise<void>;
  /** Saves the raised spec where summoned.html reads it. Default: saved.ts. */
  save?(spec: BoneSpec): SaveResult;
  /** Loads summoned.html in the frame and resolves when it is up. Default: attach the iframe and wait for `load`. */
  loadFrame?(parts: SummonParts, url: string): Promise<void>;
  /** Called at the start of each step, for tests. */
  onStep?(step: string): void;
}

export interface RitualResult {
  ok: boolean;
  /** The check that failed, or `frame` when the app could not be loaded. */
  failed?: CheckKey | 'frame';
}

export interface BonePlan {
  slot: number;
  from: { x: number; y: number; turn: number };
  to: { x: number; y: number };
}

/** Where each bone starts (inside the JSON panel) and lands (inside its slot), in the page's coordinates. Pure and the same every time. */
export function planBones(origin: Box, slots: readonly Box[]): BonePlan[] {
  const perSlot = new Map<number, number>();
  for (const s of SLOT_OF) perSlot.set(s, (perSlot.get(s) ?? 0) + 1);
  const seen = new Map<number, number>();
  return SLOT_OF.slice(0, BONES).map((slot, i) => {
    const box = slots[slot] ?? slots[0] ?? { x: 0, y: 0, width: 0, height: 0 };
    const j = seen.get(slot) ?? 0;
    seen.set(slot, j + 1);
    const across = (j + 1) / ((perSlot.get(slot) ?? 1) + 1);
    return {
      slot,
      from: {
        x: origin.x + (origin.width * (((i * 37) % 90) + 5)) / 100,
        y: origin.y + (origin.height * (((i * 53) % 90) + 5)) / 100,
        turn: ((i * 47) % 180) - 90,
      },
      to: { x: box.x + box.width * across, y: box.y + box.height * (0.35 + (0.3 * ((i * 7) % 5)) / 4) },
    };
  });
}

/**
 * The CSS `inset()` that shows only the frame's box, for a layer that covers `page`. Both boxes are in the same coordinates.
 * The bones are drawn through it, so none is ever seen outside the frame (over the checks or "Download bone.json" below it).
 */
export function clipToFrame(page: Box, frame: Box): string {
  const px = (n: number): string => `${Math.max(0, Math.round(n * 100) / 100)}px`;
  return `inset(${px(frame.y)} ${px(page.width - frame.x - frame.width)} ${px(page.height - frame.y - frame.height)} ${px(frame.x)})`;
}

/** The frame is scrolled into view only when less than this part of it is already inside the window. */
const MIN_VISIBLE = 0.6;

/** The part of a box (its top and height, in window coordinates) that is inside a window `viewportHeight` tall, from 0 to 1. 0 for a box with no height. Pure. */
export function frameVisibility(rect: { top: number; height: number }, viewportHeight: number): number {
  if (!(rect.height > 0) || !(viewportHeight > 0)) return 0;
  const shown = Math.min(rect.top + rect.height, viewportHeight) - Math.max(rect.top, 0);
  return Math.min(1, Math.max(0, shown / rect.height));
}

const reducedNow = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const realSleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Attaches the app's iframe, waits for it to load, then waits until it has drawn its samples (or gives up after 4 s and goes on). */
async function defaultLoadFrame(parts: SummonParts, url: string): Promise<void> {
  await new Promise<void>((done) => {
    parts.iframe.addEventListener('load', () => done(), { once: true });
    // A frame that never reports back must not hold the ritual: the app is there, only the signal is missing.
    setTimeout(done, 8000);
    parts.iframe.setAttribute('src', url);
    parts.frame.append(parts.iframe);
  });
  await waitForApp(parts.iframe, { sleep: realSleep, now: () => performance.now() });
}

const MARKS = { pending: () => toneGlyph('steady'), ok: () => toneGlyph('fresh'), notice: () => toneGlyph('steady'), failed: () => glyph('alert') } as const;
type RowState = keyof typeof MARKS;
const TITLES: Record<CheckKey, string> = {
  valid: 'The spec is valid',
  boundary: 'The core boundary holds',
  engine: 'The engine counted a first item',
};

function row(key: CheckKey): HTMLLIElement {
  return h(
    'li',
    { class: 'check', 'data-check': key, 'data-state': 'pending' },
    h('span', { class: 'mark' }, svg(MARKS.pending())),
    h('span', { class: 'words' }, TITLES[key], h('span', { class: 'check-sub' }, 'Checking...')),
  );
}

/**
 * The sentence of a result. Its number (files checked, days left) is plain text in the sentence and appears only when the
 * check is final, at once: a row says "Checking..." until then, so no partial count is ever drawn or read.
 */
function sentenceOf(result: CheckResult): (Node | string)[] {
  return [result.text];
}

function settle(li: HTMLElement, state: RowState, content: (Node | string)[], sub?: Node | string): void {
  li.dataset.state = state;
  li.querySelector('.mark')?.replaceChildren(svg(MARKS[state]()));
  const line = typeof sub === 'string' ? h('span', { class: 'check-sub' }, sub) : sub;
  li.querySelector('.words')?.replaceChildren(...content, ...(line ? [line] : []));
}

/** The line under the boundary check. A tick only when no core file uses the app's own words, otherwise a neutral ring: it is reported, never a failure. */
function mentionLine(text: string, count: number): HTMLElement {
  const words = count === 0 ? text : `${text}. Reported, not a failure.`;
  return h('span', { class: 'check-sub', 'data-mention': count === 0 ? 'clear' : 'some' }, svg(toneGlyph(count === 0 ? 'fresh' : 'steady')), words);
}

/** Settles a row that passed: a tick for a count of 0 words, the neutral mark when a core file uses the app's own words (reported, never a failure). */
function settleRow(li: HTMLElement, key: CheckKey, result: CheckResult, spec: BoneSpec, sources: Readonly<Record<string, string>>): void {
  // The words of the app's own name, counted in the core.
  const mentions = key === 'boundary' ? coreMentions(sources, spec) : undefined;
  settle(li, mentions && mentions.count > 0 ? 'notice' : 'ok', sentenceOf(result), mentions ? mentionLine(mentions.text, mentions.count) : undefined);
}

const finished = (animation: Animation): Promise<unknown> => animation.finished.catch(() => undefined);

/** Resets everything a earlier ritual left behind, so a second raise starts from the form. */
function reset(parts: SummonParts, spec: BoneSpec): void {
  parts.checks.replaceChildren();
  parts.notes.replaceChildren();
  parts.bones.replaceChildren();
  parts.bones.style.removeProperty('clip-path');
  parts.iframe.remove();
  parts.iframe.removeAttribute('src');
  // The app in the frame cannot be reached (no focus, no pointer) until the ritual is over and the app runs.
  parts.iframe.setAttribute('inert', '');
  delete parts.frame.dataset.app;
  parts.iframe.title = `${spec.name}, running on this device`;
  parts.ownTab.hidden = true;
  parts.fullScreen.hidden = true;
  for (const slot of parts.slots) slot.removeAttribute('data-lit');
  applyTheme(parts.frame, spec.theme);
  parts.heading.textContent = spec.name;
}

function note(parts: SummonParts, text: string, tone?: 'error'): void {
  const el = h('oss-note', { text, tone });
  parts.notes.append(el);
}

export async function runRitual(spec: BoneSpec, parts: SummonParts, deps: RitualDeps): Promise<RitualResult> {
  const reduced = (deps.reduced ?? reducedNow)();
  const sleep = deps.sleep ?? realSleep;
  // The core's source text is most of the page's weight, so it loads on the first raise, not with the page.
  const sources = deps.sources ?? (await import('./core-sources')).coreSources;
  const words = deps.words ?? domainWords;
  const step = (name: string): void => deps.onStep?.(name);
  const doc = parts.page.ownerDocument;
  const effects: Effect[] = [];
  let finale: Finale | undefined;
  const stopEffects = (): void => {
    for (const effect of effects.splice(0)) effect.stop();
  };

  reset(parts, spec);
  try {
    // Bring the frame into view only when it is mostly out of it, so a page that opens with the frame showing stays at its top.
    const view = doc.defaultView;
    const viewport = view?.innerHeight || doc.documentElement.clientHeight;
    const at = parts.frame.getBoundingClientRect();
    if (frameVisibility({ top: at.top, height: at.height }, viewport) < MIN_VISIBLE) {
      parts.frame.scrollIntoView?.({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    }

    // 1. The bones fly out of the JSON and snap into the slots of the frame.
    parts.frame.dataset.state = 'flying';
    if (!reduced) {
      effects.push(createBeam({ container: parts.page, from: parts.json, to: parts.frame, anchor: 'center', curvature: 90, duration: 1200 }));
      const page = parts.page.getBoundingClientRect();
      const rel = (el: Element): Box => {
        const r = el.getBoundingClientRect();
        return { x: r.left - page.left, y: r.top - page.top, width: r.width, height: r.height };
      };
      const ease = getComputedStyle(doc.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out';
      // Nothing is drawn outside the frame: a bone from the JSON panel shows as it enters, and none lands over the buttons below.
      parts.bones.style.setProperty('clip-path', clipToFrame({ x: 0, y: 0, width: page.width, height: page.height }, rel(parts.frame)));
      const flights: Promise<unknown>[] = [];
      // Nothing lands on the app's title text, and nothing outside the frame: a spot is found beside the title, or the item is not drawn.
      const frameBox = rel(parts.frame);
      const titles = [...parts.skeleton.querySelectorAll('.sk-name')].map(rel);
      const land = (to: { x: number; y: number }, half: { width: number; height: number }) => clearOfBox(keepInside(to, half, frameBox), half, titles, frameBox);
      // A bone is drawn at 1.35 times its size and 6px higher at its peak, so that is the room it needs.
      const boneHalf = { width: (BONE_SIZE * 1.35) / 2, height: (BONE_SIZE * 1.35) / 2 + 6 };
      planBones(rel(parts.json), parts.slots.map(rel)).forEach((b, i) => {
        const to = land(b.to, boneHalf);
        if (!to) return;
        const bone = h('span', { class: 'bone', 'aria-hidden': 'true' }, svg(glyph('bone', BONE_SIZE)));
        const at = (x: number, y: number, turn: number, scale: number): string =>
          `translate(${x - BONE_SIZE / 2}px, ${y - BONE_SIZE / 2}px) rotate(${turn}deg) scale(${scale})`;
        bone.style.transform = at(to.x, to.y, 0, 1);
        parts.bones.append(bone);
        // The bone grows as it lands (1.35), then settles to its size with the 6px drop into the slot.
        const flight = animateEl(
          bone,
          [
            { transform: at(b.from.x, b.from.y, b.from.turn, 0.8), opacity: 0, offset: 0 },
            { opacity: 1, offset: 0.2 },
            { transform: at(to.x, to.y - 6, 0, 1.35), opacity: 1, offset: 0.7 },
            { transform: at(to.x, to.y, 0, 1), opacity: 1, offset: 1 },
          ],
          { duration: RITUAL_TIMINGS.fly - 11 * STAGGER, delay: i * STAGGER, easing: ease, fill: 'backwards' },
        );
        if (flight) {
          flights.push(finished(flight).then(() => parts.slots[b.slot]?.setAttribute('data-lit', '')));
        }
      });
      // One chip for each JSON key that builds a part of the frame flies from the JSON panel into the slot it builds.
      planChips(spec).forEach((chip, i) => {
        const size = chipSize(chip.label);
        const slot = rel(parts.slots[chip.slot] ?? parts.frame);
        const spot = land({ x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 }, { width: (size.width * 1.1) / 2, height: (size.height * 1.1) / 2 + 4 });
        if (!spot) return;
        const from = chipFrom(rel(parts.json), i);
        const el = h('span', { class: 'key-chip', 'aria-hidden': 'true' }, chip.label);
        const at = (x: number, y: number, scale: number): string => `translate(${x - size.width / 2}px, ${y - size.height / 2}px) scale(${scale})`;
        el.style.transform = at(spot.x, spot.y, 1);
        parts.bones.append(el);
        const flight = animateEl(
          el,
          [
            { transform: at(from.x, from.y, 0.9), opacity: 0, offset: 0 },
            { opacity: 1, offset: 0.25 },
            { transform: at(spot.x, spot.y - 4, 1.1), opacity: 1, offset: 0.7 },
            { transform: at(spot.x, spot.y, 1), opacity: 1, offset: 1 },
          ],
          { duration: CHIP_FLIGHT, delay: i * CHIP_STAGGER, easing: ease, fill: 'backwards' },
        );
        if (flight) flights.push(finished(flight));
      });
      step('flying');
      // The guard is only for a flight that never reports back: the ritual keeps to its time either way.
      await Promise.race([Promise.all(flights), sleep(RITUAL_TIMINGS.fly + 100)]);
    } else {
      step('flying');
    }
    stopEffects();
    parts.bones.replaceChildren();
    parts.bones.style.removeProperty('clip-path');
    for (const slot of parts.slots) slot.setAttribute('data-lit', '');

    // 2. The frame is built: it carries the app's palette, and a light runs round it until the app starts.
    parts.frame.dataset.state = 'framed';
    effects.push(borderBeam(parts.frame, { size: 160, duration: 2400 }));
    parts.checks.replaceChildren(...(['valid', 'boundary', 'engine'] as const).map(row));
    step('framed');

    // The three results come first. They are pure and fast, so the rows can still tick one by one below, each only after its
    // check has passed, and nothing is saved or loaded for a spec that fails a check.
    const keys = ['valid', 'boundary', 'engine'] as const;
    const runs: Record<CheckKey, () => CheckResult> = {
      valid: () => checkSpecValid(spec),
      boundary: () => checkBoundary(sources, words),
      engine: () => checkEngine(spec, deps.now()),
    };
    const results = {} as Record<CheckKey, CheckResult>;
    for (const key of keys) {
      try {
        results[key] = runs[key]();
      } catch (error) {
        results[key] = { ok: false, text: `${TITLES[key]}: the check could not run (${error instanceof Error ? error.message : 'unknown error'}).` };
      }
    }
    const passed = keys.every((key) => results[key].ok);

    // The real app is saved and loaded now, during the frame step and before the frame grows, so the finale grows the app and
    // never a wireframe. The iframe is transparent and out of reach (inert) until it has drawn its samples.
    const url = `summoned.html?app=${encodeURIComponent(spec.id)}`;
    let saved: SaveResult | undefined;
    let loadFailed = false;
    if (passed) {
      const prepare = async (): Promise<void> => {
        saved = (deps.save ?? saveSpec)(spec);
        step('saved');
        if (saved.kept === 'memory') note(parts, 'This app cannot be kept on this device. It works for this visit only.');
        parts.frame.dataset.app = 'loading';
        try {
          await (deps.loadFrame ?? defaultLoadFrame)(parts, url);
        } catch {
          loadFailed = true;
        }
      };
      await Promise.all([reduced ? undefined : sleep(RITUAL_TIMINGS.frame), prepare()]);
    } else if (!reduced) {
      await sleep(RITUAL_TIMINGS.frame);
    }
    if (loadFailed) {
      // The checks passed: show them as they settled, say why the app is not there, and start no finale.
      for (const key of keys) {
        const li = parts.checks.querySelector<HTMLElement>(`[data-check="${key}"]`);
        if (li) settleRow(li, key, results[key], spec, sources);
      }
      stopEffects();
      parts.frame.dataset.state = 'failed';
      note(parts, 'The app could not be loaded in the frame. Raise it again to retry.', 'error');
      return { ok: false, failed: 'frame' };
    }
    if (passed) parts.frame.dataset.app = 'ready';

    // 3. The three checks tick in order. A failing check stops the list and leaves the form to the page.
    parts.frame.dataset.state = 'checking';
    // The frame (with the app in it, when the checks passed) grows to fill the screen while the checks tick (they are drawn over it),
    // holds, and settles back.
    // On a phone the checks fill most of the screen, so they finish first and the app grows after them; on a desktop the
    // app grows while they tick in a row under it.
    const phone = typeof matchMedia === 'function' && matchMedia('(max-width: 899px)').matches;
    if (!reduced && !phone) finale = startFinale(parts, { sleep, onStep: step });
    for (const [i, key] of keys.entries()) {
      const li = parts.checks.querySelector<HTMLElement>(`[data-check="${key}"]`);
      if (!li) continue;
      step(`check:${key}`);
      if (!reduced) await sleep(RITUAL_TIMINGS.tick);
      const result = results[key];
      if (!result.ok) {
        settle(li, 'failed', [result.text]);
        for (const later of keys.slice(i + 1)) {
          const rest = parts.checks.querySelector<HTMLElement>(`[data-check="${later}"] .check-sub`);
          if (rest) rest.textContent = 'Not run';
        }
        // A failing check ends the finale at once: the frame is back in its panel before the form is freed.
        finale?.end();
        await finale?.settled;
        stopEffects();
        parts.frame.dataset.state = 'failed';
        return { ok: false, failed: key };
      }
      settleRow(li, key, result, spec, sources);
    }

    // 4. The frame has settled and the app in it is already up: nothing is saved or loaded again.
    if (!reduced && phone) finale = startFinale(parts, { sleep, onStep: step });
    await finale?.settled;
    if (saved?.replaced) parts.checks.append(h('li', { class: 'check', 'data-note': 'replaced', 'data-state': 'ok' }, h('span', { class: 'mark' }, svg(MARKS.ok())), h('span', { class: 'words' }, 'Replaced the app saved under this name')));
    stopEffects();
    parts.frame.dataset.state = 'running';
    parts.iframe.removeAttribute('inert');
    parts.ownTab.setAttribute('href', url);
    parts.ownTab.hidden = false;
    parts.fullScreen.setAttribute('href', url);
    parts.fullScreen.hidden = false;
    step('running');
    parts.heading.focus({ preventScroll: true });
    return { ok: true };
  } finally {
    // However the ritual ends (an error included), the frame must not be left grown over the page.
    finale?.end();
    stopEffects();
  }
}
