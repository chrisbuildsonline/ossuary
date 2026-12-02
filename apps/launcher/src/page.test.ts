// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cryptTheme } from '../../../packages/ossuary-core/src/ui/crypt.ts';
import { stubReducedMotion } from '../../../packages/ossuary-core/src/ui/effects/stubs.ts';
import pantry from '../../pantry-reaper/bone.json';
import lich from '../../library-lich/bone.json';
import wraith from '../../warranty-wraith/bone.json';
import { REMIX_URL, REPO_URL, cards } from './cards';
import { type LauncherPage, renderLauncher } from './page';

const all = (selector: string) => [...document.body.querySelectorAll(selector)];
const card = (folder: string) => document.body.querySelector<HTMLAnchorElement>(`a.card[href="./${folder}/"]`);
/** The card's name from its content: the text of every part not hidden from screen readers. */
const nameOf = (a: Element | null) => [...(a?.querySelectorAll('.text > :not([aria-hidden="true"])') ?? [])].map((e) => e.textContent).join('');

beforeEach(() => {
  document.body.replaceChildren();
  renderLauncher(document.body, cards);
});

describe('launcher page', () => {
  it('has one headline, one supporting line, three app cards and one primary pill', () => {
    expect(all('h1').map((h) => h.textContent)).toEqual(['Everything expires. Know when.']);
    expect(all('.lede').map((p) => p.textContent)).toEqual([expect.stringMatching(/recall notices[\s\S]*one bone\.json/)]);
    expect(all('a.card')).toHaveLength(3);
    expect(all('.pill')).toHaveLength(1);
    expect(all('button.pill')).toHaveLength(1);
  });

  it('links each card to its app folder, named after the app in its bone spec', () => {
    expect(all('a.card').map((a) => [a.getAttribute('href'), nameOf(a)])).toEqual([
      ['./pantry-reaper/', pantry.name],
      ['./warranty-wraith/', wraith.name],
      ['./library-lich/', lich.name],
    ]);
    for (const a of all('a.card')) {
      expect(document.getElementById(a.getAttribute('aria-describedby')?.split(' ')[0] ?? '')?.textContent).toMatch(/^Know when /);
    }
  });

  it('heads each card with its public data, or with the tool that made it when it has none', () => {
    expect(all('a.card .eyebrow').map((e) => e.textContent)).toEqual([pantry.sources[0]?.name, wraith.sources[0]?.name, 'Made by bone-forge']);
  });

  it('has a name box labelled "Name a thing that expires" with the one primary pill "Raise it" beside it, in one form', () => {
    const form = document.body.querySelector('form.raise-box');
    const input = form?.querySelector<HTMLInputElement>('input.name-box');
    const label = form?.querySelector<HTMLLabelElement>('label.raise-label');
    expect(label?.textContent).toBe('Name a thing that expires');
    expect(label?.htmlFor).toBe(input?.id);
    expect(input?.type).toBe('text');
    expect(input?.maxLength).toBe(60);
    expect(input?.getAttribute('autocomplete')).toBe('off');
    const pill = form?.querySelector<HTMLButtonElement>('button.pill');
    expect(pill?.textContent).toBe('Raise it');
    expect(pill?.type).toBe('submit');
    // Without script the form still opens the summon page, in the same tab.
    expect(form?.getAttribute('action')).toBe('summon.html');
    expect(form?.getAttribute('method')).toBe('get');
    expect(form?.hasAttribute('target')).toBe(false);
    // The field and the pill share one row, and the pill is the only primary pill.
    expect(form?.querySelector('.raise-row')?.contains(input as Node)).toBe(true);
    expect(form?.querySelector('.raise-row')?.contains(pill as Node)).toBe(true);
    expect(all('.pill')).toHaveLength(1);
    expect(all('a.pill')).toHaveLength(0);
  });

  it('keeps the remix guide as a quiet link in a new tab, after the form', () => {
    const form = document.body.querySelector('form.raise-box');
    const guide = document.body.querySelector('a.quiet');
    expect(guide?.textContent).toBe('How remixing works');
    expect(guide?.classList.contains('pill')).toBe(false);
    expect(guide?.getAttribute('href')).toBe(REMIX_URL);
    expect(REMIX_URL).toBe(`${REPO_URL}/blob/main/docs/REMIX.md`);
    expect(guide?.getAttribute('target')).toBe('_blank');
    expect(guide?.getAttribute('rel')).toBe('noopener noreferrer');
    // The box comes first, so the one primary action is the first thing after the words.
    expect(form?.compareDocumentPosition(guide as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

describe('the name box', () => {
  const go: string[] = [];
  const submit = (name: string): boolean => {
    document.body.replaceChildren();
    go.length = 0;
    renderLauncher(document.body, cards, { navigate: (url) => go.push(url) });
    const form = document.body.querySelector('form.raise-box') as HTMLFormElement;
    (form.querySelector('input.name-box') as HTMLInputElement).value = name;
    const event = new Event('submit', { cancelable: true, bubbles: true });
    form.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('sends a typed name to the summon page in the same tab, with the raise intent in session storage', () => {
    expect(submit('Smoke alarm & co')).toBe(true);
    expect(go).toEqual(['summon.html?name=Smoke%20alarm%20%26%20co']);
    expect(sessionStorage.getItem('ossuary:summon:raise')).toBe('Smoke alarm & co');
  });

  it('trims the name and cuts it to 60 characters', () => {
    submit('  Gym pass  ');
    expect(go).toEqual(['summon.html?name=Gym%20pass']);
    submit('a'.repeat(90));
    expect(go).toEqual([`summon.html?name=${'a'.repeat(60)}`]);
  });

  it('opens the plain summon page for an empty or blank name, as the old link did', () => {
    submit('');
    expect(go).toEqual(['summon.html']);
    submit('   ');
    expect(go).toEqual(['summon.html']);
  });

  it('sends the name once per submit', () => {
    submit('Passport');
    expect(go).toHaveLength(1);
  });
});

describe('launcher source', () => {
  it('copies no colour by hand', () => {
    for (const file of ['page.ts', 'cards.ts', 'launcher.css']) {
      const text = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(text, file).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    }
  });

  it('keeps the box in one row at every width, as tall as the pill', () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'launcher.css'), 'utf8');
    expect(css).toMatch(/\.raise-row\s*\{[^}]*display:\s*flex/);
    expect(css).toMatch(/\.name-box\s*\{[^}]*min-height:\s*5[26]px/);
    expect(css).toMatch(/\.name-box\s*\{[^}]*flex:\s*1/);
  });
});

describe('launcher page, continued', () => {
  it('styles each card from the theme in its bone spec', () => {
    for (const [folder, spec, face] of [
      ['pantry-reaper', pantry, 'Fraunces'],
      ['warranty-wraith', wraith, 'Space Grotesk'],
      // No display face in its spec: the card keeps the launcher's own Inter.
      ['library-lich', lich, ''],
    ] as const) {
      const a = card(folder);
      expect(a?.style.getPropertyValue('--light-accent')).toBe(spec.theme.accent);
      expect(a?.style.getPropertyValue('--light-accent-ink')).toBe(spec.theme.accentInk);
      expect(a?.style.getPropertyValue('--light-accent-tint')).toBe(spec.theme.accentTint);
      expect(a?.style.getPropertyValue('--crypt-accent')).toBe(cryptTheme(spec.theme).accent);
      if (face) expect(a?.style.getPropertyValue('--font-display')).toContain(face);
      else expect(a?.style.getPropertyValue('--font-display')).toBe('');
      expect(a?.dataset.motif).toBe(spec.theme.motif);
    }
  });

  it('draws the candle, the ghost and the hourglass live at xl, hidden from assistive technology', () => {
    const decays = all('a.card oss-decay');
    expect(decays.map((d) => [d.getAttribute('motif'), d.getAttribute('size'), d.getAttribute('aria-hidden')])).toEqual([
      ['candle', 'xl', 'true'],
      ['ghost', 'xl', 'true'],
      ['hourglass', 'xl', 'true'],
    ]);
    expect(decays.every((d) => d.shadowRoot?.querySelector('svg.motif'))).toBe(true);
  });

  it('idles only the motif of the hovered or focused card', () => {
    const [a, b] = all('a.card');
    const idle = () => all('oss-decay[idle]').length;
    a?.dispatchEvent(new Event('pointerenter'));
    expect(idle()).toBe(1);
    a?.dispatchEvent(new Event('pointerleave'));
    b?.dispatchEvent(new Event('focus'));
    expect(all('oss-decay[idle]').map((d) => d.getAttribute('motif'))).toEqual(['ghost']);
    b?.dispatchEvent(new Event('blur'));
    expect(idle()).toBe(0);
  });

  it('has the crypt/light toggle beside the repo link', () => {
    const end = document.body.querySelector('header .top-end');
    expect(end?.querySelector('oss-mode-toggle')).toBeTruthy();
    expect(end?.querySelector('a')?.textContent).toBe('GitHub');
  });

  it('links the repo from the header and copies no colour by hand', () => {
    expect(document.body.querySelector('header a')?.getAttribute('href')).toBe(REPO_URL);
    for (const file of ['page.ts', 'cards.ts', 'launcher.css']) {
      const text = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(text, file).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    }
  });
});

describe('launcher effects', () => {
  let page: LauncherPage | undefined;
  const start = () => {
    document.body.replaceChildren();
    page = renderLauncher(document.body, cards, { effects: true });
  };
  afterEach(() => {
    page?.stop();
    page = undefined;
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.mode;
  });

  it('puts a sweep behind the label of the one pill, a light on each of the three cards and dust behind the page', () => {
    stubReducedMotion(false);
    start();
    const pill = document.body.querySelector('button.pill');
    expect(pill?.hasAttribute('data-shimmer')).toBe(true);
    expect(pill?.querySelector('.fx-layer')?.getAttribute('aria-hidden')).toBe('true');
    // The label reads the same with the sweep behind it.
    expect(pill?.textContent).toBe('Raise it');
    expect(all('a.card').map((a) => a.hasAttribute('data-spotlight'))).toEqual([true, true, true]);
    expect(document.querySelector('canvas.fx-dust')?.getAttribute('aria-hidden')).toBe('true');
    // The pill is still the only primary pill.
    expect(all('.pill')).toHaveLength(1);
  });

  it('adds no layer to the words of a card: its name, blurb and source are still its own', () => {
    stubReducedMotion(false);
    start();
    expect(all('a.card').map(nameOf)).toEqual([pantry.name, wraith.name, lich.name]);
    expect(all('a.card .text').every((t) => t.querySelector('.fx-layer') === null)).toBe(true);
  });

  it('brings in the intro and the three cards with an entrance that leaves them in place without script', () => {
    stubReducedMotion(false);
    start();
    for (const el of [...all('.intro'), ...all('.apps > li')]) {
      expect(el.getAttribute('style'), el.className).toBeNull();
      expect(el.hasAttribute('hidden')).toBe(false);
    }
  });

  it('draws no effect at all under reduced motion, only the beams as still lines', () => {
    stubReducedMotion(true);
    start();
    expect(all('.fx-layer:not(.fx-beam)')).toHaveLength(0);
    expect(all('.fx-beam')).toHaveLength(3);
    expect(document.querySelector('canvas')).toBeNull();
    expect(all('[data-spotlight], [data-shimmer]')).toHaveLength(0);
  });

  it('keeps dust to the crypt: it leaves in light and returns with the crypt', async () => {
    stubReducedMotion(false);
    start();
    expect(document.querySelector('canvas.fx-dust')).not.toBeNull();
    document.documentElement.dataset.mode = 'light';
    await vi.waitFor(() => expect(document.querySelector('canvas')).toBeNull());
    document.documentElement.dataset.mode = 'crypt';
    await vi.waitFor(() => expect(document.querySelector('canvas.fx-dust')).not.toBeNull());
  });

  it('removes every layer, canvas and listener on stop()', () => {
    stubReducedMotion(false);
    start();
    page?.stop();
    expect(all('.fx-layer')).toHaveLength(0);
    expect(document.querySelector('canvas')).toBeNull();
    expect(all('[data-spotlight], [data-shimmer]')).toHaveLength(0);
  });
});
