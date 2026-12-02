// The launcher: one headline, one line, the three apps as cards in their own themes, and one pill to the summon page.
import { h, svg } from '../../../packages/ossuary-core/src/ui/elements/base.ts';
import '../../../packages/ossuary-core/src/ui/elements/oss-decay.ts';
import '../../../packages/ossuary-core/src/ui/elements/oss-mode-toggle.ts';
import { type Effect, blurFade, reducedMotion, shimmer, spotlight, startDust } from '../../../packages/ossuary-core/src/ui/effects/index.ts';
import { glyph } from '../../../packages/ossuary-core/src/ui/glyphs.ts';
import { applyTheme } from '../../../packages/ossuary-core/src/ui/theme.ts';
import { type CardData, REMIX_URL, REPO_URL } from './cards';
import { type HeroHandle, STAKES, mountHero } from './hero';
import { NAME_MAX, markRaise, summonUrl } from './summon/params';

const newTab = { target: '_blank', rel: 'noopener noreferrer' };

export interface LauncherOptions {
  /** Starts the ported effects (shimmer, spotlight, blur-fade, dust). Off by default, so a test renders the bare page. */
  effects?: boolean;
  /** Where "Raise it" goes. Default: the same tab, through `location.assign`. A test passes its own to see the address. */
  navigate?: (url: string) => void;
}

export interface LauncherPage {
  /** The hero: the chip, its caption and (with effects) the three beams. */
  hero: HeroHandle;
  /** Removes every layer, canvas and listener the effects added. Safe to call twice. */
  stop(): void;
}

/** Where each card motif starts and rests (when still), and the range and pace of the slow loop on the first screen. */
const START_FRACTION = 0.75;
const LOOP_TOP = 0.95;
const LOOP_LOW = 0.2;
const LOOP_STEP = 0.05;
const LOOP_MS = 1200;

/**
 * Burns the three card motifs down slowly and on a loop, by setting only their `fraction` (oss-decay tweens it with its own
 * `--dur-4` transition). Still under reduced motion and while the tab is hidden; stop() removes the timer and the listeners.
 */
function loopDecay(doc: Document, decays: readonly HTMLElement[]): Effect {
  const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  let fraction = START_FRACTION;
  let timer: ReturnType<typeof setInterval> | undefined;
  const show = (): void => {
    for (const d of decays) d.setAttribute('fraction', String(fraction));
  };
  const clear = (): void => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  };
  const sync = (): void => {
    if (reducedMotion()) {
      clear();
      fraction = START_FRACTION;
      show();
    } else if (doc.hidden) clear();
    else if (timer === undefined) {
      timer = setInterval(() => {
        const next = Math.round((fraction - LOOP_STEP) * 20) / 20;
        fraction = next < LOOP_LOW ? LOOP_TOP : next;
        show();
      }, LOOP_MS);
    }
  };
  query?.addEventListener?.('change', sync);
  doc.addEventListener('visibilitychange', sync);
  sync();
  let live = true;
  return {
    stop() {
      if (!live) return;
      live = false;
      clear();
      query?.removeEventListener?.('change', sync);
      doc.removeEventListener('visibilitychange', sync);
    },
  };
}

function appCard(c: CardData): HTMLLIElement {
  const id = `app-${c.folder}`;
  const decay = h('oss-decay', { motif: c.motif, tone: 'fresh', fraction: String(START_FRACTION), size: 'xl' });
  const described = [`${id}-blurb`, `${id}-source`, ...(c.teaser ? [`${id}-teaser`] : [])].join(' ');
  const link = h(
    'a',
    // Named from its content, the app name (the only part not hidden); the blurb, the teaser and the source describe it.
    { class: 'card', href: c.href, 'aria-describedby': described, ...(c.teaser ? { 'data-teaser': '' } : {}) },
    h('span', { class: 'art' }, decay),
    h(
      'span',
      { class: 'text' },
      h('span', { class: 'eyebrow', id: `${id}-source`, 'aria-hidden': 'true' }, c.source),
      h('span', { class: 'name', id: `${id}-name` }, c.name),
      h('span', { class: 'blurb', id: `${id}-blurb`, 'aria-hidden': 'true' }, c.blurb),
      c.teaser ? h('span', { class: 'teaser', id: `${id}-teaser`, 'aria-hidden': 'true' }, c.teaser) : null,
      h('span', { class: 'go', 'aria-hidden': 'true' }, 'Open', svg(glyph('arrow'))),
    ),
  );
  applyTheme(link, c.theme);
  // Only the hovered or focused card idles, so at most one motif moves (DESIGN.md section 5).
  for (const [type, idle] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]] as const) {
    link.addEventListener(type, () => decay.toggleAttribute('idle', idle));
  }
  return h('li', {}, link);
}

export function renderLauncher(root: ParentNode, cards: readonly CardData[], options: LauncherOptions = {}): LauncherPage {
  const top = h(
    'header',
    { class: 'top' },
    h('span', { class: 'brand' }, svg(glyph('bone')), 'Ossuary'),
    h('div', { class: 'top-end' }, h('oss-mode-toggle'), h('a', { class: 'link', href: REPO_URL, ...newTab }, 'GitHub')),
  );
  const intro = h(
    'div',
    { class: 'intro' },
    h('h1', {}, h('span', {}, 'Everything expires.'), ' ', h('span', {}, 'Know when.')),
    h(
      'p',
      { class: 'lede' },
      // What people lose comes first, as plain text, then the sentence about the bone spec.
      h('span', { class: 'stakes' }, STAKES),
      ' ',
      h(
        'span',
        { class: 'spec-line' },
        'Warranty Wraith checks what you bought against US recall notices and writes the claim before the warranty runs out. Every app here is one bone.json; raise your own below.',
      ),
    ),
  );
  // The one primary pill is the submit of the name box. A name goes to the summon page, which starts raising it; with no name the
  // pill just opens the summon page, as the old link did. The remix guide stays a quiet link in a new tab.
  const nameInput = h('input', {
    id: 'raise-name',
    class: 'name-box',
    type: 'text',
    name: 'name',
    maxlength: String(NAME_MAX),
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: 'For example, Passport',
  });
  const pill = h('button', { class: 'pill', type: 'submit' }, 'Raise it', svg(glyph('arrow')));
  // Without script the form is a plain GET to the summon page, which then only fills in the name.
  const raiseBox = h(
    'form',
    { class: 'raise-box', action: 'summon.html', method: 'get' },
    h('label', { class: 'raise-label', for: nameInput.id }, 'Name a thing that expires'),
    h('div', { class: 'raise-row' }, nameInput, pill),
  );
  const go = options.navigate ?? ((url: string): void => void root.ownerDocument?.defaultView?.location.assign(url));
  raiseBox.addEventListener('submit', (e) => {
    e.preventDefault();
    // The raise itself is asked for through this tab's session storage, which no other site can write.
    let session: Storage | null = null;
    try {
      session = root.ownerDocument?.defaultView?.sessionStorage ?? null;
    } catch {
      session = null;
    }
    markRaise(session, nameInput.value);
    go(summonUrl(nameInput.value));
  });
  const apps = h('ul', { class: 'apps', 'aria-label': 'Apps' }, cards.map(appCard));
  const main = h(
    'main',
    { class: 'launcher' },
    intro,
    h('div', { class: 'cta' }, raiseBox, h('a', { class: 'link quiet', href: REMIX_URL, ...newTab }, 'How remixing works')),
    apps,
  );
  root.append(top, main);

  // The hero goes between the words and the cards. Its beams are an effect; its chip and caption are not.
  const hero = mountHero(main, [...apps.querySelectorAll<HTMLElement>('a.card')], { beams: options.effects === true });
  const effects: Effect[] = [];
  if (options.effects) {
    const doc = main.ownerDocument;
    effects.push(startDust(doc.body));
    effects.push(loopDecay(doc, [...apps.querySelectorAll<HTMLElement>('a.card oss-decay')]));
    effects.push(shimmer(pill));
    for (const link of apps.querySelectorAll<HTMLElement>('a.card')) effects.push(spotlight(link));
    // The headline and the cards are there at the first paint; only the extra, the bone.json chip, comes in.
    const extras = [...main.querySelectorAll<HTMLElement>('figure.hero')];
    if (extras.length > 0) effects.push(blurFade(extras, { step: 90 }));
  }
  return {
    hero,
    stop() {
      hero.stop();
      for (const effect of effects.splice(0)) effect.stop();
    },
  };
}
