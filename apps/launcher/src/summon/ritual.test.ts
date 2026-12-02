// @vitest-environment happy-dom
// The ritual: bones fly from the JSON into the frame, three real checks tick in order and the real app loads (task 7.2).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type BoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { svg } from '../../../../packages/ossuary-core/src/ui/elements/base.ts';
import { stubReducedMotion } from '../../../../packages/ossuary-core/src/ui/effects/stubs.ts';
import { glyph, toneGlyph } from '../../../../packages/ossuary-core/src/ui/glyphs.ts';
import words from '../../../../scripts/domain-words.json';
import { buildSpec } from './build-spec';
import { checkEngine } from './checks';
import { coreSources } from './core-sources';
import { palettes, presets } from './presets';
import { RITUAL_TIMINGS, type RitualDeps, clipToFrame, planBones, runRitual } from './ritual';
import { type SummonPage, renderSummon } from './summon';

let root: HTMLElement;
let page: SummonPage;

function specFor(preset = 0, name?: string): BoneSpec {
  const p = presets[preset];
  const r = buildSpec({ name: name ?? p?.name ?? '', lifespans: p?.lifespans ?? [], motif: 'ghost', palette: palettes[1]?.id ?? 'spectral' });
  if (!r.spec) throw new Error(r.issues.join('; '));
  return r.spec;
}

const now = { day: '2026-12-01', minuteOfDay: 600 };
const sleeps: number[] = [];
const steps: string[] = [];
/** Every wait is instant and recorded, and the frame is "loaded" by setting its src, as a test has no network. */
function deps(extra: Partial<RitualDeps> = {}): RitualDeps {
  return {
    now: () => now,
    sleep: async (ms) => void sleeps.push(ms),
    save: vi.fn(() => ({ kept: 'device' as const, replaced: false })),
    loadFrame: async (parts, url) => parts.iframe.setAttribute('src', url),
    onStep: (step) => void steps.push(step),
    ...extra,
  };
}

beforeEach(() => {
  root = document.createElement('div');
  document.body.replaceChildren(root);
  page = renderSummon(root, { effects: false });
  sleeps.length = 0;
  steps.length = 0;
  stubReducedMotion(false);
});
afterEach(() => {
  page.stop();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const rows = () => [...page.parts.checks.querySelectorAll<HTMLElement>('li[data-check]')];
/** A row's sentence as a person reads it: each ticker is its final value. */
function sentence(li: Element): string {
  const copy = li.cloneNode(true) as Element;
  for (const t of copy.querySelectorAll('oss-ticker')) t.replaceWith(t.getAttribute('value') ?? '');
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('planBones', () => {
  const origin = { x: 700, y: 100, width: 300, height: 500 };
  const targets = [
    { x: 100, y: 20, width: 200, height: 40 },
    { x: 100, y: 80, width: 200, height: 40 },
    { x: 100, y: 140, width: 90, height: 100 },
    { x: 210, y: 140, width: 90, height: 100 },
    { x: 100, y: 260, width: 200, height: 48 },
  ];

  it('sends 12 bones, every slot at least one, each from inside the JSON panel to inside its slot', () => {
    const plan = planBones(origin, targets);
    expect(plan).toHaveLength(12);
    expect(new Set(plan.map((b) => b.slot))).toEqual(new Set([0, 1, 2, 3, 4]));
    for (const b of plan) {
      expect(b.from.x).toBeGreaterThanOrEqual(origin.x);
      expect(b.from.x).toBeLessThanOrEqual(origin.x + origin.width);
      expect(b.from.y).toBeGreaterThanOrEqual(origin.y);
      expect(b.from.y).toBeLessThanOrEqual(origin.y + origin.height);
      const slot = targets[b.slot] as (typeof targets)[number];
      expect(b.to.x).toBeGreaterThanOrEqual(slot.x);
      expect(b.to.x).toBeLessThanOrEqual(slot.x + slot.width);
      expect(b.to.y).toBeGreaterThanOrEqual(slot.y);
      expect(b.to.y).toBeLessThanOrEqual(slot.y + slot.height);
    }
  });

  it('is the same plan every time, so a replay flies the same way', () => {
    expect(planBones(origin, targets)).toEqual(planBones(origin, targets));
  });

  it('fits the whole ritual in 4 seconds', () => {
    const { fly, frame, tick } = RITUAL_TIMINGS;
    expect(fly + frame + 3 * tick).toBeLessThanOrEqual(4000);
  });
});

describe('clipToFrame', () => {
  it('is the inset of the frame inside the page box, as a CSS inset() string', () => {
    const page = { x: 0, y: 0, width: 1000, height: 800 };
    expect(clipToFrame(page, { x: 380, y: 120, width: 400, height: 300 })).toBe('inset(120px 220px 380px 380px)');
    // The same frame when the page box itself starts somewhere else: both are in the page's coordinates, so only the sizes matter.
    expect(clipToFrame(page, { x: 0, y: 0, width: 1000, height: 800 })).toBe('inset(0px 0px 0px 0px)');
  });

  it('never gives a negative inset, even for a frame that sticks out of the page', () => {
    const clip = clipToFrame({ x: 0, y: 0, width: 300, height: 300 }, { x: -10, y: 280, width: 400, height: 100 });
    expect(clip).toBe('inset(280px 0px 0px 0px)');
    expect(clip).not.toMatch(/-\d/);
  });

  it('lands every planned bone inside the frame it is clipped to', () => {
    const frame = { x: 100, y: 100, width: 300, height: 400 };
    // The slots sit inside the frame with its padding (16px) around them.
    const slots = [
      { x: 116, y: 116, width: 268, height: 56 },
      { x: 116, y: 188, width: 268, height: 72 },
      { x: 116, y: 276, width: 128, height: 100 },
      { x: 256, y: 276, width: 128, height: 100 },
      { x: 116, y: 440, width: 268, height: 52 },
    ];
    for (const b of planBones({ x: 500, y: 100, width: 200, height: 400 }, slots)) {
      expect(b.to.x).toBeGreaterThanOrEqual(frame.x);
      expect(b.to.x).toBeLessThanOrEqual(frame.x + frame.width);
      expect(b.to.y).toBeGreaterThanOrEqual(frame.y);
      expect(b.to.y).toBeLessThanOrEqual(frame.y + frame.height);
    }
  });
});

describe('the ritual: the bones stay inside the frame', () => {
  const clip = () => page.parts.bones.style.getPropertyValue('clip-path');

  it('clips the layer of bones to the frame while they fly, and clears it when they are gone', async () => {
    const at: Record<string, string> = {};
    const d = deps({ onStep: (s) => void (steps.push(s), (at[s] = clip())) });
    await runRitual(specFor(), page.parts, d);
    expect(at.flying).toMatch(/^inset\(/);
    expect(clip()).toBe('');
  });

  it('clears the clip again on a second raise before the new flight sets its own', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(clip()).toBe('');
    const at: string[] = [];
    await runRitual(specFor(1), page.parts, deps({ onStep: (s) => void (s === 'flying' && at.push(clip())) }));
    expect(at).toHaveLength(1);
    expect(at[0]).toMatch(/^inset\(/);
    expect(clip()).toBe('');
  });

  it('sets no clip under reduced motion, where no bone is drawn', async () => {
    const at: string[] = [];
    await runRitual(specFor(), page.parts, deps({ reduced: () => true, onStep: (s) => void (s === 'flying' && at.push(clip())) }));
    expect(at).toEqual(['']);
    expect(page.parts.bones.querySelectorAll('.bone')).toHaveLength(0);
  });

  it('keeps the bones hidden from assistive technology and the ritual inside 4 seconds', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(page.parts.bones.getAttribute('aria-hidden')).toBe('true');
    const { fly, frame, tick } = RITUAL_TIMINGS;
    expect(fly + frame + 3 * tick).toBeLessThanOrEqual(4000);
  });
});

describe('the ritual: the order of the steps', () => {
  it('flies, frames, ticks the three checks in order, saves, then starts the app', async () => {
    const d = deps();
    const result = await runRitual(specFor(), page.parts, d);
    expect(result).toMatchObject({ ok: true });
    expect(steps).toEqual(['flying', 'framed', 'check:valid', 'check:boundary', 'check:engine', 'saved', 'running']);
    expect(d.save).toHaveBeenCalledTimes(1);
    expect(page.parts.frame.dataset.state).toBe('running');
  });

  it('shows each check as a row with its words and a glyph, ticked only after it passed', async () => {
    const seen: string[][] = [];
    const d = deps({ onStep: (s) => void (steps.push(s), seen.push(rows().map((r) => r.dataset.state ?? ''))) });
    await runRitual(specFor(), page.parts, d);
    // At each check step the checks before it are done and the ones after are still waiting.
    expect(seen[steps.indexOf('check:valid')]).toEqual(['pending', 'pending', 'pending']);
    expect(seen[steps.indexOf('check:boundary')]).toEqual(['ok', 'pending', 'pending']);
    expect(seen[steps.indexOf('check:engine')]).toEqual(['ok', 'ok', 'pending']);
    expect(rows().map((r) => r.dataset.state)).toEqual(['ok', 'ok', 'ok']);
    expect(rows().map((r) => r.dataset.check)).toEqual(['valid', 'boundary', 'engine']);
    for (const r of rows()) expect(r.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('counts the boundary files and the days left into tickers, with the true values in the words', async () => {
    const spec = specFor();
    await runRitual(spec, page.parts, deps());
    const [valid, boundary, engine] = rows();
    expect(sentence(valid as HTMLElement)).toBe('The spec is valid');
    const files = Object.keys(coreSources).length;
    expect(sentence(boundary as HTMLElement)).toContain(`The core boundary holds (${files} files checked)`);
    expect(boundary?.querySelector('oss-ticker')?.getAttribute('value')).toBe(String(files));
    expect(sentence(boundary as HTMLElement)).toMatch(/0 core files mention passport/);
    const days = checkEngine(spec, now).count;
    expect(sentence(engine as HTMLElement)).toBe(`The engine counted a first item: Passport: ${days} days left`);
    expect(engine?.querySelector('oss-ticker')?.getAttribute('value')).toBe(String(days));
  });

  it('draws the mention line with a tick only when the count is 0, and a neutral glyph with plain words otherwise', async () => {
    const mark = (li: Element | undefined) => li?.querySelector('.check-sub svg')?.outerHTML;
    const tick = svg(toneGlyph('fresh')).outerHTML;
    const neutral = svg(toneGlyph('steady')).outerHTML;

    await runRitual(specFor(), page.parts, deps());
    let sub = rows()[1]?.querySelector('.check-sub');
    expect(sub?.getAttribute('data-mention')).toBe('clear');
    expect(mark(rows()[1])).toBe(tick);
    // With a count of 0 the row itself is ticked too.
    expect(rows()[1]?.dataset.state).toBe('ok');
    expect(rows()[1]?.querySelector('.mark svg')?.outerHTML).toBe(tick);

    // A core file that does use the word: reported, not a failure, and not a tick anywhere on the row.
    const doctored = { ...coreSources, 'src/ui/a.ts': 'const x = "passport";' };
    const result = await runRitual(specFor(), page.parts, deps({ sources: doctored, words }));
    expect(result.ok).toBe(true);
    sub = rows()[1]?.querySelector('.check-sub');
    expect(sub?.getAttribute('data-mention')).toBe('some');
    expect(sub?.textContent?.trim()).toBe('1 core file mentions passport. Reported, not a failure.');
    expect(mark(rows()[1])).toBe(neutral);
    expect(mark(rows()[1])).not.toBe(svg(glyph('alert')).outerHTML);
    expect(rows()[1]?.dataset.state).toBe('notice');
    expect(rows()[1]?.querySelector('.mark svg')?.outerHTML).toBe(neutral);
    expect(rows()[1]?.querySelector('.mark svg')?.outerHTML).not.toBe(tick);
    expect(sentence(rows()[1] as HTMLElement)).toContain('The core boundary holds');
    // The other two rows are still ticked, and the ritual went on to start the app.
    expect([rows()[0]?.dataset.state, rows()[2]?.dataset.state]).toEqual(['ok', 'ok']);
    expect(page.parts.frame.dataset.state).toBe('running');
  });

  it('says there is nothing to look for when every word of the name is one the skeleton uses', async () => {
    const generic = specFor(0, 'Domain name');
    generic.lifespans[0]!.label = 'Domain name';
    await runRitual(generic, page.parts, deps());
    const sub = rows()[1]?.querySelector('.check-sub');
    expect(sub?.textContent?.trim()).toBe('No distinctive words to look for');
    expect(sub?.getAttribute('data-mention')).toBe('clear');
  });

  it('makes the frame from the spec, applies its palette and writes the app name in the heading', async () => {
    const spec = specFor(1);
    await runRitual(spec, page.parts, deps());
    expect(page.parts.frame.hasAttribute('data-themed')).toBe(true);
    expect(page.parts.frame.dataset.motif).toBe('ghost');
    expect(page.parts.heading.textContent).toBe('Gym pass');
    expect(page.parts.slots.every((s) => s.hasAttribute('data-lit'))).toBe(true);
  });

  it('draws 12 bones that are hidden from assistive technology and takes them away when the frame is built', async () => {
    const atFlying: { count: number; hidden: boolean }[] = [];
    const d = deps({
      onStep: (s) => {
        steps.push(s);
        if (s === 'flying') atFlying.push({ count: page.parts.bones.querySelectorAll('.bone').length, hidden: page.parts.bones.getAttribute('aria-hidden') === 'true' });
      },
    });
    await runRitual(specFor(), page.parts, d);
    expect(atFlying).toEqual([{ count: 12, hidden: true }]);
    expect(page.parts.bones.querySelectorAll('.bone')).toHaveLength(0);
  });

  it('runs the beam while the bones fly and the border light while the frame is built, and ends both', async () => {
    const at: Record<string, { beam: number; light: number }> = {};
    const d = deps({
      onStep: (s) => {
        steps.push(s);
        at[s] = { beam: page.parts.page.querySelectorAll('svg.fx-beam').length, light: page.parts.frame.querySelectorAll('.fx-border-beam').length };
      },
    });
    await runRitual(specFor(), page.parts, d);
    expect(at.flying).toEqual({ beam: 1, light: 0 });
    expect(at.framed).toEqual({ beam: 0, light: 1 });
    expect(at['check:engine']).toEqual({ beam: 0, light: 1 });
    expect(at.running).toEqual({ beam: 0, light: 0 });
    expect(page.parts.page.querySelectorAll('.fx-layer')).toHaveLength(0);
    expect(page.parts.frame.querySelectorAll('.fx-layer')).toHaveLength(0);
  });

  it('never waits longer than 4 seconds in all', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(sleeps.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(4000);
  });
});

describe('the ritual: the end', () => {
  it('saves the spec, points the frame at summoned.html for this app and moves focus to the heading', async () => {
    const save = vi.fn(() => ({ kept: 'device' as const, replaced: false }));
    const spec = specFor();
    await runRitual(spec, page.parts, deps({ save }));
    expect(save).toHaveBeenCalledWith(spec);
    expect(page.parts.iframe.getAttribute('src')).toBe('summoned.html?app=passport');
    expect(page.parts.iframe.title).toContain('Passport');
    expect(document.activeElement).toBe(page.parts.heading);
    const own = page.parts.ownTab;
    expect(own.hidden).toBe(false);
    expect(own.getAttribute('href')).toBe('summoned.html?app=passport');
    expect(own.getAttribute('target')).toBe('_blank');
    expect(own.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('saves before it loads the frame, so the app finds its spec', async () => {
    const order: string[] = [];
    await runRitual(
      specFor(),
      page.parts,
      deps({
        save: () => (order.push('save'), { kept: 'device', replaced: false }),
        loadFrame: async () => void order.push('load'),
      }),
    );
    expect(order).toEqual(['save', 'load']);
  });

  it('says so in the checks list when it replaced an app saved under the same name', async () => {
    await runRitual(specFor(), page.parts, deps({ save: () => ({ kept: 'device', replaced: true }) }));
    expect(page.parts.checks.textContent).toContain('Replaced the app saved under this name');
    expect(rows()).toHaveLength(3);
  });

  it('says in a note that the app cannot be kept when storage is blocked, and still runs it for this visit', async () => {
    const result = await runRitual(specFor(), page.parts, deps({ save: () => ({ kept: 'memory', replaced: false }) }));
    expect(result.ok).toBe(true);
    expect(page.parts.notes.querySelector('oss-note')?.getAttribute('text')).toMatch(/cannot be kept on this device/);
    expect(page.parts.iframe.getAttribute('src')).toBe('summoned.html?app=passport');
  });

  it('starts again cleanly when it is raised a second time', async () => {
    await runRitual(specFor(), page.parts, deps());
    await runRitual(specFor(1), page.parts, deps());
    expect(rows()).toHaveLength(3);
    expect(page.parts.checks.textContent).not.toContain('Replaced');
    expect(page.parts.iframe.getAttribute('src')).toBe('summoned.html?app=gym-pass');
    expect(page.parts.bones.querySelectorAll('.bone')).toHaveLength(0);
  });
});

describe('the ritual: a check fails', () => {
  it('stops at a boundary that is broken, with the reason in words and a glyph, and starts nothing', async () => {
    const d = deps({ sources: { 'src/engine/x.ts': 'export const pantry = 1;' }, words });
    const result = await runRitual(specFor(), page.parts, d);
    expect(result).toMatchObject({ ok: false, failed: 'boundary' });
    expect(rows().map((r) => r.dataset.state)).toEqual(['ok', 'failed', 'pending']);
    expect(sentence(rows()[1] as HTMLElement)).toMatch(/^The core boundary is broken: .*pantry/);
    expect(rows()[1]?.querySelector('svg')).toBeTruthy();
    expect(sentence(rows()[2] as HTMLElement)).toContain('Not run');
    expect(steps).not.toContain('check:engine');
    expect(steps).not.toContain('saved');
    expect(steps).not.toContain('running');
    expect(d.save).not.toHaveBeenCalled();
    expect(page.parts.iframe.getAttribute('src')).toBeNull();
    expect(page.parts.frame.dataset.state).toBe('failed');
    expect(page.parts.frame.querySelectorAll('.fx-layer')).toHaveLength(0);
  });

  it('stops at a spec that does not validate, before the other two checks', async () => {
    const spec = specFor();
    const broken = { ...spec, lifespans: [{ ...spec.lifespans[0], startField: 'nowhere' }] } as unknown as BoneSpec;
    const result = await runRitual(broken, page.parts, deps());
    expect(result).toMatchObject({ ok: false, failed: 'valid' });
    expect(rows().map((r) => r.dataset.state)).toEqual(['failed', 'pending', 'pending']);
    expect(sentence(rows()[0] as HTMLElement)).toContain('nowhere');
  });

  it('leaves the form editable: the page frees it when the ritual returns', async () => {
    let page2: SummonPage | undefined;
    const raise = vi.fn((spec: BoneSpec, parts: SummonPage['parts']) => runRitual(spec, parts, deps({ sources: { 'src/engine/x.ts': 'pantry' }, words })));
    root.replaceChildren();
    page.stop();
    page2 = renderSummon(root, { effects: false, raise });
    const form = root.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(raise).toHaveBeenCalled());
    await vi.waitFor(() => expect((root.querySelector('fieldset.fields') as HTMLFieldSetElement).disabled).toBe(false));
    expect((root.querySelector('button.pill') as HTMLButtonElement).disabled).toBe(false);
    page = page2;
  });
});

describe('the ritual: reduced motion', () => {
  beforeEach(() => stubReducedMotion(true));

  it('shows the finished frame and the three ticked checks at once, with nothing moving', async () => {
    const d = deps();
    await runRitual(specFor(), page.parts, d);
    expect(sleeps).toEqual([]);
    expect(page.parts.bones.querySelectorAll('.bone')).toHaveLength(0);
    expect(page.parts.page.querySelectorAll('.fx-layer')).toHaveLength(0);
    expect(rows().map((r) => r.dataset.state)).toEqual(['ok', 'ok', 'ok']);
    expect(page.parts.slots.every((s) => s.hasAttribute('data-lit'))).toBe(true);
    expect(page.parts.frame.dataset.state).toBe('running');
    expect(page.parts.iframe.getAttribute('src')).toBe('summoned.html?app=passport');
  });

  it('still lists the steps in order, and a failing check still stops the list', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(steps).toEqual(['flying', 'framed', 'check:valid', 'check:boundary', 'check:engine', 'saved', 'running']);
    steps.length = 0;
    const result = await runRitual(specFor(), page.parts, deps({ sources: { 'src/engine/x.ts': 'pantry' }, words }));
    expect(result.ok).toBe(false);
    expect(rows().map((r) => r.dataset.state)).toEqual(['ok', 'failed', 'pending']);
  });
});

describe('the ritual on desktop', () => {
  /** A desktop window: wide, with or without reduced motion. */
  function desktop(reduced: boolean): void {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduced : query.includes('min-width: 900px'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  }
  /** Records each Web Animation the ritual starts, and finishes it at once. */
  function recordAnimations(): { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] {
    const calls: { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] = [];
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, keyframes, options) {
      calls.push({ el: this, keyframes: keyframes as Keyframe[], options: options as KeyframeAnimationOptions });
      return { finished: Promise.resolve(), cancel() {} } as unknown as Animation;
    });
    return calls;
  }
  afterEach(() => vi.restoreAllMocks());

  it('scrolls the frame into view at a desktop width, smoothly, before the bones fly', async () => {
    desktop(false);
    const scroll = vi.fn();
    page.parts.frame.scrollIntoView = scroll;
    const at: number[] = [];
    await runRitual(specFor(), page.parts, deps({ onStep: (s) => void (s === 'flying' && at.push(scroll.mock.calls.length)) }));
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    expect(at).toEqual([1]);
  });

  it('scrolls at once, not smoothly, under reduced motion, and draws no bones', async () => {
    desktop(true);
    const scroll = vi.fn();
    page.parts.frame.scrollIntoView = scroll;
    const calls = recordAnimations();
    await runRitual(specFor(), page.parts, deps());
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
    expect(calls.filter((c) => c.el.classList.contains('bone'))).toHaveLength(0);
  });

  it('draws bigger bones that scale up as they land and settle back to their size', async () => {
    desktop(false);
    const calls = recordAnimations();
    const sizes: number[] = [];
    await runRitual(
      specFor(),
      page.parts,
      deps({
        onStep: (s) => {
          if (s !== 'flying') return;
          for (const bone of page.parts.bones.querySelectorAll('.bone svg')) sizes.push(Number(bone.getAttribute('width')));
        },
      }),
    );
    expect(sizes).toHaveLength(12);
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(40);
    const flights = calls.filter((c) => c.el.classList.contains('bone'));
    expect(flights).toHaveLength(12);
    const scaleOf = (k: Keyframe) => Number(/scale\(([\d.]+)\)/.exec(String(k.transform ?? ''))?.[1] ?? Number.NaN);
    for (const { keyframes, options } of flights) {
      const scales = keyframes.filter((k) => k.transform !== undefined).map(scaleOf);
      const peak = Math.max(...scales);
      expect(peak).toBeGreaterThanOrEqual(1.25);
      // The peak comes after the start and before the end, and the bone settles back to 1.
      expect(scales.indexOf(peak)).toBeGreaterThan(0);
      expect(scales.at(-1)).toBe(1);
      expect(scales[0]).toBeLessThan(1);
      expect(Number(options.delay ?? 0) + Number(options.duration ?? 0)).toBeLessThanOrEqual(RITUAL_TIMINGS.fly);
    }
    for (const bone of page.parts.bones.querySelectorAll('.bone')) expect(bone.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('the checks list', () => {
  it('is a named list that is also a polite live region, and the rows are list items', async () => {
    await runRitual(specFor(), page.parts, deps());
    expect(page.parts.checks.tagName).toBe('OL');
    // role="status" on an <ol> would take away its list role (axe: listitem), so the live region is aria-live instead.
    expect(page.parts.checks.hasAttribute('role')).toBe(false);
    expect(page.parts.checks.getAttribute('aria-live')).toBe('polite');
    expect(page.parts.checks.getAttribute('aria-label')).toBeTruthy();
    expect(page.parts.checks.querySelectorAll(':scope > li').length).toBeGreaterThanOrEqual(3);
  });
});
