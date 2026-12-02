// @vitest-environment happy-dom
// The launcher hero (requirement 13): the stakes line in the lede, a plain bone.json chip with its caption, and three beams
// from the chip, each ending on its own card.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubReducedMotion } from '../../../packages/ossuary-core/src/ui/effects/stubs.ts';
import { CAPTION, STAKES } from './hero';
import { cards } from './cards';
import { type LauncherPage, renderLauncher } from './page';

let page: LauncherPage | undefined;
const all = <T extends Element = HTMLElement>(selector: string): T[] => [...document.body.querySelectorAll<T>(selector)];
const one = <T extends Element = HTMLElement>(selector: string): T => {
  const el = document.body.querySelector<T>(selector);
  if (!el) throw new Error(`nothing matches ${selector}`);
  return el;
};
const start = (effects = true) => {
  document.body.replaceChildren();
  page = renderLauncher(document.body, cards, { effects });
  return page;
};

beforeEach(() => stubReducedMotion(false));
afterEach(() => {
  page?.stop();
  page = undefined;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  delete document.documentElement.dataset.mode;
});

describe('the stakes line', () => {
  it('is plain text in the lede, with the headline and the bone spec sentence kept', () => {
    start(false);
    expect(STAKES).toBe('The TV that died a week after its warranty. The milk you poured out. The library fine.');
    const stakes = one('.lede .stakes');
    expect(stakes.textContent).toBe(STAKES);
    expect(stakes.children).toHaveLength(0);
    expect(stakes.closest('[aria-hidden="true"]')).toBeNull();
    // The most original feature leads: the recall check and the ready claim, then raising your own app.
    expect(one('.lede').textContent).toContain('Warranty Wraith checks what you bought against US recall notices and writes the claim before the warranty runs out.');
    expect(one('.lede').textContent).toContain('Every app here is one bone.json; raise your own below.');
    expect(one('.lede').textContent).not.toContain('three share');
    expect(all('h1').map((h) => h.textContent)).toEqual(['Everything expires. Know when.']);
    expect(all('.lede')).toHaveLength(1);
  });

  it('comes before the sentence about the recall check and bone.json', () => {
    start(false);
    const text = one('.lede').textContent ?? '';
    expect(text.indexOf(STAKES)).toBe(0);
    expect(text.indexOf('Warranty Wraith checks')).toBeGreaterThan(STAKES.length - 1);
  });
});

describe('the chip', () => {
  it('reads bone.json with the caption "Each app is one bone.json", and is text: not a link, a button or a tab stop', () => {
    start(false);
    const figure = one('figure.hero');
    const chip = one('.chip');
    expect(chip.textContent).toBe('bone.json');
    expect(chip.tagName).toBe('SPAN');
    expect(chip.closest('a, button')).toBeNull();
    expect(chip.hasAttribute('tabindex')).toBe(false);
    expect(chip.hasAttribute('role')).toBe(false);
    expect(chip.classList.contains('pill')).toBe(false);
    // Each app has its own bone.json, so the caption says that, not "one spec, three apps".
    expect(CAPTION).toBe('Each app is one bone.json');
    expect(figure.querySelector('figcaption')?.textContent).toBe(CAPTION);
    expect(figure.contains(chip)).toBe(true);
  });

  it('sits between the words and the cards, and the page keeps one primary pill', () => {
    start(false);
    const figure = one('figure.hero');
    const cta = one('.cta');
    const apps = one('ul.apps');
    expect(cta.compareDocumentPosition(figure)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(figure.compareDocumentPosition(apps)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(all('button.pill')).toHaveLength(1);
    expect(all('a.pill')).toHaveLength(0);
    expect(all('.pill')).toHaveLength(1);
  });
});

describe('the beams', () => {
  it('are three decorations from the chip, each ending on its own card', () => {
    const hero = start().hero;
    const svgs = all('svg.fx-beam');
    expect(svgs).toHaveLength(3);
    for (const s of svgs) {
      expect(s.getAttribute('aria-hidden')).toBe('true');
      expect(s.hasAttribute('tabindex')).toBe(false);
    }
    const links = all('a.card');
    expect(hero?.beams).toHaveLength(3);
    hero?.beams.forEach((beam, i) => {
      expect(beam.card).toBe(links[i]);
      expect(beam.card.contains(beam.to)).toBe(true);
      expect(beam.to.getAttribute('aria-hidden')).toBe('true');
      expect(one('.chip').contains(beam.from)).toBe(true);
      expect(beam.svg.querySelector('path')?.getAttribute('d')).toMatch(/^M [\d.-]+,[\d.-]+ Q /);
    });
    // Three different cards: no two beams share an end.
    expect(new Set(hero?.beams.map((b) => b.to)).size).toBe(3);
  });

  it('pulse in the crypt: each carries a gradient pulse along its path', () => {
    start();
    for (const s of all('svg.fx-beam')) {
      expect(s.querySelector('.fx-beam-pulse')).not.toBeNull();
      expect(s.querySelector('animate')).not.toBeNull();
    }
    expect(one('figure.hero').hasAttribute('data-still')).toBe(false);
  });

  it('are still lines with no pulse under reduced motion, and the words are the same', () => {
    stubReducedMotion(true);
    start();
    expect(all('svg.fx-beam')).toHaveLength(3);
    for (const s of all('svg.fx-beam')) {
      expect(s.querySelector('.fx-beam-pulse')).toBeNull();
      expect(s.querySelector('animate')).toBeNull();
      expect(s.querySelector('.fx-beam-still')).not.toBeNull();
    }
    expect(one('figure.hero').hasAttribute('data-still')).toBe(true);
    expect(one('.lede .stakes').textContent).toBe(STAKES);
    expect(one('.chip').textContent).toBe('bone.json');
    expect(all('a.card')).toHaveLength(3);
  });

  it('become still lines in light and pulse again in the crypt', async () => {
    start();
    document.documentElement.dataset.mode = 'light';
    await vi.waitFor(() => expect(one('figure.hero').hasAttribute('data-still')).toBe(true));
    expect(all('svg.fx-beam')).toHaveLength(3);
    document.documentElement.dataset.mode = 'crypt';
    await vi.waitFor(() => expect(one('figure.hero').hasAttribute('data-still')).toBe(false));
  });

  it('are made again for the other layout when the window crosses 900px', () => {
    let desktop = false;
    const listeners = new Set<() => void>();
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return query.includes('min-width: 900px') ? desktop : false;
      },
      media: query,
      addEventListener: (_: string, fn: () => void) => void listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => void listeners.delete(fn),
    }));
    const hero = start().hero;
    const before = all('svg.fx-beam');
    expect(before).toHaveLength(3);
    expect(hero?.layout()).toBe('phone');
    desktop = true;
    for (const fn of [...listeners]) fn();
    const after = all('svg.fx-beam');
    expect(after).toHaveLength(3);
    expect(after.some((s) => before.includes(s))).toBe(false);
    expect(hero?.layout()).toBe('desktop');
    expect(hero?.beams.every((b, i) => b.card === all('a.card')[i])).toBe(true);
  });

  it('refresh when a card moves under a hover, so each stays attached to its card', () => {
    const hero = start().hero;
    const spy = vi.spyOn(hero?.beams[0]?.beam ?? ({} as { refresh(): void }), 'refresh');
    one('a.card').dispatchEvent(new Event('transitionend'));
    expect(spy).toHaveBeenCalled();
  });

  it('leave nothing behind on stop(): no beam, no dock, no start mark', () => {
    start();
    page?.stop();
    expect(all('svg.fx-beam')).toHaveLength(0);
    expect(all('.beam-dock, .beam-start')).toHaveLength(0);
    page?.stop();
  });
});

describe('the hero is made of tokens', () => {
  it('writes no colour literal in hero.ts', () => {
    const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'hero.ts'), 'utf8');
    expect(text).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });
});
