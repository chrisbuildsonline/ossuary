// @vitest-environment happy-dom
// summon.html: the form, the live JSON and its validation, the download and the one primary pill (task 7.1).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type BoneSpec, parseBoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { stubReducedMotion } from '../../../../packages/ossuary-core/src/ui/effects/stubs.ts';
import { DEFAULT_LOOK, deriveLook } from './look';
import { palettes, presets } from './presets';
import { type SummonPage, renderSummon, takeSummonParams } from './summon';

let root: HTMLElement;
let page: SummonPage | undefined;

beforeEach(() => {
  root = document.createElement('div');
  document.body.replaceChildren(root);
});
afterEach(() => {
  page?.stop();
  page = undefined;
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  delete document.documentElement.dataset.mode;
});

const q = <T extends Element = HTMLElement>(selector: string): T => {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`nothing matches ${selector}`);
  return el;
};
const all = <T extends Element = HTMLElement>(selector: string): T[] => [...root.querySelectorAll<T>(selector)];
const mount = (deps: Parameters<typeof renderSummon>[1] = { effects: false }) => {
  page = renderSummon(root, deps);
  return page;
};
/** Types into a field the way a visitor does: set the value, then fire `input`. */
function type(el: HTMLInputElement | HTMLSelectElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}
const nameInput = () => q<HTMLInputElement>('input[name="name"]');
const raise = () => q<HTMLButtonElement>('button.pill');
const jsonText = () => q('pre.json').textContent ?? '';
const jsonSpec = () => JSON.parse(jsonText()) as BoneSpec;
const status = () => q('#spec-status');
const rows = () => all<HTMLElement>('.lifespan');
const rowInput = (i: number, name: string) => rows()[i]?.querySelector<HTMLInputElement>(`[name="${name}"]`) as HTMLInputElement;
const describedBy = (el: Element) =>
  (el.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');
const checked = (name: string) => all<HTMLInputElement>(`input[name="${name}"]`).find((r) => r.checked)?.value;
/** Picks a radio the way the browser does: it becomes checked and fires `change`. */
function choose(name: string, value: string): void {
  const radio = all<HTMLInputElement>(`input[name="${name}"]`).find((r) => r.value === value);
  if (!radio) throw new Error(`no ${name} radio with value ${value}`);
  radio.checked = true;
  radio.dispatchEvent(new Event('change', { bubbles: true }));
}
const click = (el: Element) => el.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }));
const submit = () => q<HTMLFormElement>('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

describe('summon page: the default state', () => {
  it('starts with a valid preset, a motif and a palette chosen, and "Raise it" enabled', () => {
    mount();
    expect(nameInput().value).toBe(presets[0]?.name);
    expect(rows()).toHaveLength(presets[0]?.lifespans.length ?? 0);
    expect(all('input[name="motif"]').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(1);
    expect(all('input[name="palette"]').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(1);
    expect(raise().textContent).toBe('Raise it');
    expect(raise().disabled).toBe(false);
    expect(parseBoneSpec(jsonSpec()).ok).toBe(true);
    expect(jsonSpec().id).toBe('passport');
  });

  it('has a title first, labelled fields and a way back to the launcher from the brand', () => {
    mount();
    expect(all('h1').map((h) => h.textContent)).toEqual(['Raise a new app']);
    const label = q<HTMLLabelElement>(`label[for="${nameInput().id}"]`);
    expect(label.textContent).toMatch(/expires/i);
    const brand = q<HTMLAnchorElement>('header a.brand');
    expect(brand.getAttribute('href')).toBe('index.html');
    expect(brand.textContent).toContain('Ossuary');
    expect(q('header oss-mode-toggle')).toBeTruthy();
  });

  it('shows the three panels in the order form, ritual and frame, then JSON', () => {
    mount();
    expect(all('section.panel').map((s) => s.id)).toEqual(['panel-form', 'panel-ritual', 'panel-json']);
    for (const s of all('section.panel')) expect(document.getElementById(s.getAttribute('aria-labelledby') ?? '')?.textContent).toBeTruthy();
  });

  it('offers the four presets, the three motifs and the four palettes, each with a visible name', () => {
    mount();
    expect(all('button.chip').map((b) => b.textContent)).toEqual(['Passport', 'Gym pass', 'Sourdough starter', 'Car inspection']);
    expect(all<HTMLInputElement>('input[name="motif"]').map((r) => r.value)).toEqual(['candle', 'ghost', 'hourglass']);
    expect(all<HTMLInputElement>('input[name="palette"]').map((r) => r.value)).toEqual(palettes.map((p) => p.id));
    for (const r of all<HTMLInputElement>('input[name="palette"], input[name="motif"]')) {
      expect(r.closest('label')?.textContent?.trim().length).toBeGreaterThan(2);
    }
  });
});

describe('summon page: presets and lifespans', () => {
  it('fills the name and the lifespans from a chip and leaves the motif and the palette as chosen', () => {
    mount();
    choose('motif', 'ghost');
    choose('palette', 'spectral');
    const sourdough = all('button.chip').find((b) => b.textContent === 'Sourdough starter') as HTMLElement;
    click(sourdough);
    expect(nameInput().value).toBe('Sourdough starter');
    expect(rows().map((_, i) => [rowInput(i, 'label').value, rowInput(i, 'amount').value, (rows()[i]?.querySelector('select') as HTMLSelectElement).value])).toEqual([
      ['Feed', '7', 'day'],
      ['Discard', '90', 'day'],
    ]);
    expect(checked('motif')).toBe('ghost');
    expect(checked('palette')).toBe('spectral');
    expect(jsonSpec().id).toBe('sourdough-starter');
    expect(jsonSpec().theme?.motif).toBe('ghost');
  });

  it('marks the chip that matches the form as pressed', () => {
    mount();
    expect(all('button.chip').map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false']);
    click(all('button.chip')[1] as HTMLElement);
    expect(all('button.chip').map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false', 'false']);
  });

  it('adds lifespans up to 4 and removes them down to 1', () => {
    mount();
    expect(rows()).toHaveLength(1);
    expect(q<HTMLButtonElement>('.lifespan button.remove').disabled).toBe(true);
    for (let n = 2; n <= 4; n++) {
      click(q('button.add-lifespan'));
      expect(rows()).toHaveLength(n);
      expect(jsonSpec().lifespans).toHaveLength(n);
    }
    expect(q('button.add-lifespan').hidden).toBe(true);
    expect(all<HTMLButtonElement>('button.remove').every((b) => !b.disabled)).toBe(true);
    click(all('button.remove')[1] as HTMLElement);
    expect(rows()).toHaveLength(3);
    expect(q('button.add-lifespan').hidden).toBe(false);
    while (rows().length > 1) click(q('button.remove'));
    expect(q<HTMLButtonElement>('button.remove').disabled).toBe(true);
    expect(raise().disabled).toBe(false);
  });

  it('names every lifespan field for a screen reader and gives each row a legend', () => {
    mount();
    click(q('button.add-lifespan'));
    expect(rows().map((r) => r.querySelector('legend')?.textContent)).toEqual(['Lifespan 1', 'Lifespan 2']);
    for (const field of all<HTMLInputElement | HTMLSelectElement>('.lifespan input, .lifespan select')) {
      expect(document.querySelector(`label[for="${field.id}"]`)?.textContent, field.name).toBeTruthy();
    }
    expect(all('button.remove').map((b) => b.getAttribute('aria-label'))).toEqual(['Remove lifespan 1', 'Remove lifespan 2']);
  });
});

describe('summon page: your own name', () => {
  const pressed = () => all('button.chip').map((b) => b.getAttribute('aria-pressed'));
  const labels = () => rows().map((_, i) => rowInput(i, 'label').value);

  it('clears the pressed chip as soon as the name is typed in, even to the same words, and presses it again with a click', () => {
    mount();
    expect(pressed()).toEqual(['true', 'false', 'false', 'false']);
    type(nameInput(), 'Passport');
    expect(pressed()).toEqual(['false', 'false', 'false', 'false']);
    click(all('button.chip')[2] as HTMLElement);
    expect(pressed()).toEqual(['false', 'false', 'true', 'false']);
    type(nameInput(), 'Sourdough starter!');
    expect(pressed()).toEqual(['false', 'false', 'false', 'false']);
  });

  it('keeps the first lifespan label equal to the name until the visitor edits that label', () => {
    mount();
    type(nameInput(), 'Domain name');
    expect(labels()).toEqual(['Domain name']);
    expect(jsonSpec().lifespans[0]?.label).toBe('Domain name');
    type(nameInput(), 'Season ticket');
    expect(labels()).toEqual(['Season ticket']);
    type(rowInput(0, 'label'), 'Validity');
    type(nameInput(), 'Library card');
    expect(labels()).toEqual(['Validity']);
    // A chip sets its own labels, and following resumes only when the preset's first label is its name.
    click(all('button.chip')[0] as HTMLElement);
    type(nameInput(), 'Visa');
    expect(labels()).toEqual(['Visa']);
  });

  it('does not follow the name for a preset whose first label is not its name, and does not blank the label with the name', () => {
    mount();
    click(all('button.chip')[1] as HTMLElement);
    type(nameInput(), 'Club card');
    expect(labels()).toEqual(['Membership', 'Freeze']);
    click(all('button.chip')[0] as HTMLElement);
    type(nameInput(), '');
    expect(labels()).toEqual(['Passport']);
    expect(rowInput(0, 'label').hasAttribute('aria-describedby')).toBe(false);
  });

  const unitOf = (i: number) => rows()[i]?.querySelector('select') as HTMLSelectElement;
  const length = (i: number) => [rowInput(i, 'amount').value, unitOf(i).value];

  it('starts a typed name from 1 year, not the preset length, and only in lifespan 1', () => {
    mount();
    expect(length(0)).toEqual(['10', 'year']);
    const amount = rowInput(0, 'amount');
    nameInput().focus();
    type(nameInput(), 'Smoke alarm battery');
    expect(length(0)).toEqual(['1', 'year']);
    expect(jsonSpec().lifespans[0]?.base).toMatchObject({ amount: 1, unit: 'year' });
    // The control is updated in place, so typing is not interrupted.
    expect(rowInput(0, 'amount')).toBe(amount);
    expect(document.activeElement).toBe(nameInput());

    click(all('button.chip')[2] as HTMLElement);
    expect([length(0), length(1)]).toEqual([['7', 'day'], ['90', 'day']]);
    type(nameInput(), 'Starter jar');
    expect([length(0), length(1)]).toEqual([['1', 'year'], ['90', 'day']]);
  });

  it('keeps a length the visitor changed, and gives a chip its own length back', () => {
    mount();
    type(rowInput(0, 'amount'), '5');
    type(nameInput(), 'Visa');
    expect(length(0)).toEqual(['5', 'year']);

    click(all('button.chip')[0] as HTMLElement);
    expect(length(0)).toEqual(['10', 'year']);
    type(unitOf(0), 'month');
    type(nameInput(), 'Library card');
    expect(length(0)).toEqual(['10', 'month']);

    // The chip counts as the visitor's own choice no longer: typing a name resets again.
    click(all('button.chip')[0] as HTMLElement);
    type(nameInput(), 'Season ticket');
    expect(length(0)).toEqual(['1', 'year']);
    type(nameInput(), 'Season ticket 2');
    expect(length(0)).toEqual(['1', 'year']);
  });

  it('gives "Add a lifespan" real labels in order, skipping those in use, and never "Lifespan 2"', () => {
    mount();
    for (let n = 2; n <= 4; n++) click(q('button.add-lifespan'));
    expect(labels()).toEqual(['Passport', 'Renewal', 'Reminder', 'Grace period']);
    for (const label of labels()) expect(label).not.toMatch(/^Lifespan \d/);
    click(all('button.remove')[1] as HTMLElement);
    click(q('button.add-lifespan'));
    expect(labels()).toEqual(['Passport', 'Reminder', 'Grace period', 'Renewal']);
    type(rowInput(1, 'label'), 'renewal');
    click(all('button.remove')[3] as HTMLElement);
    click(q('button.add-lifespan'));
    expect(labels()).toEqual(['Passport', 'renewal', 'Grace period', 'Reminder']);
    expect(status().textContent).toContain('Valid bone spec');
  });

  it('reads the date fields naturally in the JSON for every default label', () => {
    mount();
    for (let n = 2; n <= 4; n++) click(q('button.add-lifespan'));
    expect(jsonSpec().entity.fields.filter((f) => f.kind === 'date').map((f) => f.label)).toEqual([
      'Start of Passport',
      'Start of Renewal',
      'Start of Reminder',
      'Start of Grace period',
    ]);
    expect(jsonSpec().lifespans[0]?.stages[0]?.label).toBe('Active');
  });
});

describe('summon page: errors', () => {
  it('shows the reason beside an empty name with aria-describedby, and disables "Raise it"', () => {
    mount();
    type(nameInput(), '');
    expect(describedBy(nameInput())).toBe('Give your thing a name.');
    expect(nameInput().getAttribute('aria-invalid')).toBe('true');
    expect(raise().disabled).toBe(true);
    type(nameInput(), 'Passport');
    expect(nameInput().hasAttribute('aria-describedby')).toBe(false);
    expect(nameInput().getAttribute('aria-invalid')).toBe('false');
    expect(raise().disabled).toBe(false);
  });

  it('shows a blank lifespan label and an amount outside 1 to 999 next to their own fields', () => {
    mount();
    type(rowInput(0, 'label'), '  ');
    expect(describedBy(rowInput(0, 'label'))).toBe('Give this lifespan a label.');
    expect(raise().disabled).toBe(true);
    type(rowInput(0, 'label'), 'Passport');
    for (const bad of ['0', '1000', '', '2.5']) {
      type(rowInput(0, 'amount'), bad);
      expect(describedBy(rowInput(0, 'amount')), bad).toBe('Use a whole number from 1 to 999.');
      expect(raise().disabled, bad).toBe(true);
    }
    type(rowInput(0, 'amount'), '999');
    expect(rowInput(0, 'amount').hasAttribute('aria-describedby')).toBe(false);
    expect(raise().disabled).toBe(false);
  });

  it('asks for a different name when the id belongs to a built-in app, and does not raise', () => {
    mount();
    type(nameInput(), 'Pantry Reaper');
    expect(describedBy(nameInput())).toMatch(/choose a different name/i);
    expect(raise().disabled).toBe(true);
  });

  it('puts each error under an alert glyph, so colour is never the only signal', () => {
    mount();
    type(nameInput(), '');
    const error = document.getElementById(nameInput().getAttribute('aria-describedby') ?? '');
    expect(error?.querySelector('svg')).toBeTruthy();
  });
});

describe('summon page: the live JSON and its validation', () => {
  it('rebuilds the JSON on every change, without a reload', () => {
    mount();
    type(nameInput(), 'Gym pass');
    expect(jsonSpec().id).toBe('gym-pass');
    expect(jsonSpec().name).toBe('Gym pass');
    type(rowInput(0, 'amount'), '3');
    expect(jsonSpec().lifespans[0]?.base).toMatchObject({ amount: 3 });
    choose('palette', 'verdigris');
    expect(jsonSpec().theme?.accent).toBe(palettes.find((p) => p.id === 'verdigris')?.theme.accent);
  });

  it('says "Valid bone spec" with a glyph in a region with role="status"', () => {
    mount();
    expect(status().getAttribute('role')).toBe('status');
    expect(status().textContent).toContain('Valid bone spec');
    expect(status().querySelector('svg')).toBeTruthy();
  });

  it('lists each issue as path: message when the spec is not valid, and says so in words and a glyph', () => {
    mount();
    type(nameInput(), 'Launcher');
    expect(status().textContent).not.toContain('Valid bone spec');
    expect(status().textContent).toMatch(/Not valid/);
    expect(status().querySelector('svg')).toBeTruthy();
    expect(all('#spec-status li').map((li) => li.textContent)).toEqual([expect.stringMatching(/^id: .*different name/)]);
    expect(jsonText()).not.toContain('"id"');
  });

  it('shows the JSON as selectable text in a labelled, keyboard-scrollable region', () => {
    mount();
    const pre = q('pre.json');
    expect(pre.getAttribute('role')).toBe('region');
    expect(pre.getAttribute('aria-label')).toBe('Bone spec JSON');
    expect(pre.getAttribute('tabindex')).toBe('0');
    expect(pre.closest('[aria-hidden="true"]')).toBeNull();
  });
});

describe('summon page: the download', () => {
  it('saves the spec as bone.json, the same text as the JSON region', () => {
    const download = vi.fn();
    mount({ effects: false, download });
    const button = q<HTMLButtonElement>('button.download');
    expect(button.textContent).toContain('Download bone.json');
    click(button);
    expect(download).toHaveBeenCalledTimes(1);
    const [name, text, mime] = download.mock.calls[0] as [string, string, string];
    expect(name).toBe('bone.json');
    expect(mime).toBe('application/json');
    expect(JSON.parse(text)).toEqual(jsonSpec());
    expect(parseBoneSpec(JSON.parse(text)).ok).toBe(true);
  });

  it('is disabled while the spec is not valid and names the command that takes it from there', () => {
    const download = vi.fn();
    mount({ effects: false, download });
    type(nameInput(), '');
    expect(q<HTMLButtonElement>('button.download').disabled).toBe(true);
    click(q('button.download'));
    expect(download).not.toHaveBeenCalled();
    expect(q('#panel-ritual').textContent).toContain('bun run bone-forge');
  });
});

describe('summon page: one primary pill', () => {
  it('has exactly one primary pill, "Raise it", and every other button is quiet', () => {
    mount();
    expect(all('.pill')).toHaveLength(1);
    expect(q('.pill').textContent).toBe('Raise it');
    expect(q<HTMLButtonElement>('.pill').type).toBe('submit');
    for (const b of all<HTMLButtonElement>('button:not(.pill)')) expect(b.className, b.textContent ?? '').toMatch(/chip|ghost|remove|add-lifespan|download/);
  });

  it('hands a valid spec to the ritual, keeps the form from changing while it runs and frees it after', async () => {
    let finish: () => void = () => {};
    const run = vi.fn(() => new Promise<void>((done) => (finish = done)));
    const summon = mount({ effects: false, raise: run });
    submit();
    expect(run).toHaveBeenCalledTimes(1);
    const [spec, parts] = run.mock.calls[0] as unknown as [BoneSpec, typeof summon.parts];
    expect(spec.id).toBe('passport');
    expect(parts.frame).toBe(q('.frame'));
    expect(parts.checks).toBe(q('ol.checks'));
    expect(raise().disabled).toBe(true);
    expect(q<HTMLFieldSetElement>('form fieldset.fields').disabled).toBe(true);
    submit();
    expect(run).toHaveBeenCalledTimes(1);
    finish();
    await vi.waitFor(() => expect(raise().disabled).toBe(false));
    expect(q<HTMLFieldSetElement>('form fieldset.fields').disabled).toBe(false);
  });

  it('does not raise an invalid spec', () => {
    const run = vi.fn(async () => {});
    mount({ effects: false, raise: run });
    type(nameInput(), '');
    submit();
    expect(run).not.toHaveBeenCalled();
  });

  it('frees the form again when the ritual throws', async () => {
    const run = vi.fn(async () => {
      throw new Error('boom');
    });
    mount({ effects: false, raise: run });
    submit();
    await vi.waitFor(() => expect(raise().disabled).toBe(false));
  });
});

describe('summon page: effects', () => {
  it('under reduced motion draws no effect layer and no dust canvas', () => {
    stubReducedMotion(true);
    mount({});
    expect(all('.fx-layer')).toHaveLength(0);
    expect(document.querySelector('canvas')).toBeNull();
    expect(raise().hasAttribute('data-shimmer')).toBe(false);
  });

  it('shimmers "Raise it" while it can be pressed, puts dust behind the page and removes both on stop()', () => {
    stubReducedMotion(false);
    const summon = mount({});
    expect(raise().hasAttribute('data-shimmer')).toBe(true);
    expect(raise().querySelector('.fx-layer')?.getAttribute('aria-hidden')).toBe('true');
    expect(document.querySelector('canvas.fx-dust')?.getAttribute('aria-hidden')).toBe('true');
    type(nameInput(), '');
    expect(raise().hasAttribute('data-shimmer')).toBe(false);
    type(nameInput(), 'Passport');
    expect(raise().hasAttribute('data-shimmer')).toBe(true);
    // The label reads the same with the sweep behind it.
    expect(raise().textContent).toBe('Raise it');
    summon.stop();
    expect(all('.fx-layer')).toHaveLength(0);
    expect(document.querySelector('canvas')).toBeNull();
  });
});

/** The text of each `@media <query> { ... }` block of a stylesheet (braces matched), and the sheet without them. */
function splitMedia(css: string): { blocks: { query: string; body: string }[]; rest: string } {
  const blocks: { query: string; body: string }[] = [];
  let rest = '';
  let at = 0;
  for (;;) {
    const start = css.indexOf('@media', at);
    if (start < 0) break;
    const open = css.indexOf('{', start);
    let depth = 1;
    let end = open + 1;
    while (depth > 0 && end < css.length) depth += css[end++] === '{' ? 1 : css[end - 1] === '}' ? -1 : 0;
    blocks.push({ query: css.slice(start + 6, open).trim(), body: css.slice(open + 1, end - 1) });
    rest += css.slice(at, start);
    at = end;
  }
  return { blocks, rest: rest + css.slice(at) };
}

describe('summon page: the raise bar hides no choice', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'summon.css'), 'utf8');
  const { blocks, rest } = splitMedia(css);
  const rule = (text: string, selector: string): string => new RegExp(`(?:^|[}/])\\s*${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`).exec(text)?.[1] ?? '';

  it('is a plain block at the end of the form from 900px up: not sticky, no fade, no negative margin', () => {
    const base = rule(rest, '.raise');
    expect(base).not.toBe('');
    expect(base).not.toMatch(/position:\s*sticky|position:\s*fixed|linear-gradient|calc\(-1/);
    // No wider query puts it back.
    for (const b of blocks.filter((x) => /min-width/.test(x.query))) expect(rule(b.body, '.raise'), b.query).not.toMatch(/sticky|fixed/);
  });

  // The stylesheet has more than one 899px block (the finale's and the phone layout), so the rules of all of them count.
  const phoneBody = blocks
    .filter((b) => b.query === '(max-width: 899px)')
    .map((b) => b.body)
    .join('\n');

  it('stays sticky on the phone, under the 899px query, with its fade', () => {
    expect(phoneBody).not.toBe('');
    const bar = rule(phoneBody, '.raise');
    expect(bar).toMatch(/position:\s*sticky/);
    expect(bar).toMatch(/linear-gradient/);
  });

  it('keeps the sticky bar at the bottom of the screen on the phone, ending the form so the last choice is above it', () => {
    expect(rule(phoneBody, '.raise')).toMatch(/bottom:\s*0/);
  });
});

describe('summon page: tokens only', () => {
  it('writes no colour literal in its script or its styles', () => {
    for (const file of ['summon.ts', 'summon.css']) {
      const text = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(text, file).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    }
  });

  it('links the launcher styles and its own in summon.html, with a relative way back', () => {
    const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../summon.html'), 'utf8');
    expect(html).toContain('href="/src/launcher.css"');
    expect(html).toContain('href="/src/summon/summon.css"');
    expect(html).toContain('<title>Raise a new app');
    expect(html).toContain('<meta name="theme-color" content="#0d0f14" />');
    expect(html).not.toMatch(/serviceWorker|sw\.js/);
  });
});

describe('summon page: started from the launcher box (requirement 27)', () => {
  const pending = () => vi.fn(async (_spec: BoneSpec) => undefined);
  const later = (ms = 30) => new Promise((done) => setTimeout(done, ms));

  it('fills the name as if it was typed: no chip pressed, label 1 follows it, length 1 year', () => {
    mount({ effects: false, initial: { name: 'Smoke alarm battery', raise: false } });
    expect(nameInput().value).toBe('Smoke alarm battery');
    for (const chip of all('button.chip')) expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(rowInput(0, 'label').value).toBe('Smoke alarm battery');
    expect(rowInput(0, 'amount').value).toBe('1');
    expect(q<HTMLSelectElement>('.lifespan select').value).toBe('year');
    expect(jsonSpec().id).toBe('smoke-alarm-battery');
    expect(jsonSpec().name).toBe('Smoke alarm battery');
    expect(parseBoneSpec(jsonSpec()).ok).toBe(true);
  });

  it('only fills the name when raise is not set, and starts nothing', async () => {
    const raiseFn = pending();
    mount({ effects: false, raise: raiseFn, initial: { name: 'Passport', raise: false } });
    await later();
    expect(raiseFn).not.toHaveBeenCalled();
    expect(raise().disabled).toBe(false);
  });

  it('starts the ritual once by itself with the valid spec, as if "Raise it" was pressed', async () => {
    const raiseFn = pending();
    mount({ effects: false, raise: raiseFn, initial: { name: 'Smoke alarm battery', raise: true } });
    await vi.waitFor(() => expect(raiseFn).toHaveBeenCalledTimes(1));
    expect(raiseFn.mock.calls[0]?.[0].id).toBe('smoke-alarm-battery');
    // The form is shut while it runs and open again after it, like a pressed button.
    await vi.waitFor(() => expect(raise().disabled).toBe(false));
    await later();
    expect(raiseFn).toHaveBeenCalledTimes(1);
  });

  it('waits for the page to load before it starts', async () => {
    Object.defineProperty(document, 'readyState', { configurable: true, get: () => 'loading' });
    try {
      const raiseFn = pending();
      mount({ effects: false, raise: raiseFn, initial: { name: 'Gym pass', raise: true } });
      await later();
      expect(raiseFn).not.toHaveBeenCalled();
      Object.defineProperty(document, 'readyState', { configurable: true, get: () => 'complete' });
      window.dispatchEvent(new Event('load'));
      await vi.waitFor(() => expect(raiseFn).toHaveBeenCalledTimes(1));
    } finally {
      delete (document as unknown as Record<string, unknown>).readyState;
    }
  });

  it('does not start with a name that builds no valid spec, and shows the reason by the field', async () => {
    const raiseFn = pending();
    mount({ effects: false, raise: raiseFn, initial: { name: 'launcher', raise: true } });
    await later();
    expect(raiseFn).not.toHaveBeenCalled();
    expect(raise().disabled).toBe(true);
    expect(nameInput().getAttribute('aria-invalid')).toBe('true');
    expect(describedBy(nameInput())).not.toBe('');
  });

  it('starts nothing when the page is stopped before it has loaded', async () => {
    const raiseFn = pending();
    const started = mount({ effects: false, raise: raiseFn, initial: { name: 'Passport', raise: true } });
    started.stop();
    await later();
    expect(raiseFn).not.toHaveBeenCalled();
  });

  it('keeps the default form when there is no initial name', () => {
    mount({ effects: false });
    expect(nameInput().value).toBe(presets[0]?.name);
    expect(q('button.chip[data-preset="Passport"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('puts the name in the field as text, never as markup', () => {
    mount({ effects: false, initial: { name: '<img src=x onerror=alert(1)>', raise: false } });
    expect(nameInput().value).toBe('<img src=x onerror=alert(1)>');
    expect(all('img')).toHaveLength(0);
  });
});

describe('summon page: reading the address once (requirement 27.4)', () => {
  const session = (intent?: string) => {
    const m = new Map<string, string>(intent === undefined ? [] : [['ossuary:summon:raise', intent]]);
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
  };
  const win = (search: string) => {
    const replaceState = vi.fn();
    return { replaceState, window: { location: { search, pathname: '/ossuary/summon.html' }, history: { replaceState } } as unknown as Pick<Window, 'location' | 'history'> };
  };

  it('raises only with the intent the launcher left in this tab, then clears both the query and the intent', () => {
    const { window, replaceState } = win('?name=Smoke%20alarm');
    const store = session('Smoke alarm');
    expect(takeSummonParams(window, store)).toEqual({ name: 'Smoke alarm', raise: true });
    expect(replaceState).toHaveBeenCalledWith(null, '', '/ossuary/summon.html');
    expect(store.m.size).toBe(0);
  });

  it('never raises from a crafted link: ?raise=1 with no intent only prefills the name', () => {
    const { window } = win('?name=Smoke%20alarm&raise=1');
    expect(takeSummonParams(window, session())).toEqual({ name: 'Smoke alarm', raise: false });
  });

  it('leaves the address alone when there is no name', () => {
    const { window, replaceState } = win('?raise=1');
    expect(takeSummonParams(window, session())).toBeUndefined();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('still returns the name when the address cannot be rewritten', () => {
    const { window, replaceState } = win('?name=Passport');
    replaceState.mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(takeSummonParams(window, session())).toEqual({ name: 'Passport', raise: false });
  });
});

describe('summon page: an app already saved under the name (requirement 27)', () => {
  const pending = () => vi.fn(async (_spec: BoneSpec) => undefined);
  const later = (ms = 30) => new Promise((done) => setTimeout(done, ms));

  it('does not raise it again by itself, and offers "Open it" instead', async () => {
    const raiseFn = pending();
    const saved = (id: string) => id === 'smoke-alarm-battery';
    mount({ effects: false, raise: raiseFn, initial: { name: 'Smoke alarm battery', raise: true }, isSaved: saved });
    await later();
    expect(raiseFn).not.toHaveBeenCalled();
    const open = q('a.open-saved') as HTMLAnchorElement;
    expect(open.textContent).toContain('Open it');
    expect(open.getAttribute('href')).toBe('summoned.html?app=smoke-alarm-battery');
    // "Raise it" is still there to replace it on purpose.
    expect(raise().disabled).toBe(false);
  });
});

describe('summon page: a typed name gets its own look (requirement 31)', () => {
  const MOTIF_IDS = ['candle', 'ghost', 'hourglass'];
  const NAMES = ['Fire extinguisher', 'Smoke alarm battery', 'Driving licence', 'Contact lenses', 'Fishing permit', 'Tax return'];

  it('sets the motif and palette radios to the derived look, and shows it in the JSON', () => {
    mount();
    type(nameInput(), 'Fire extinguisher');
    const look = deriveLook('Fire extinguisher');
    expect(checked('motif')).toBe(look.motif);
    expect(checked('palette')).toBe(look.palette);
    expect(jsonSpec().theme?.motif).toBe(look.motif);
    const palette = palettes.find((p) => p.id === look.palette);
    expect(jsonSpec().theme?.accent).toBe(palette?.theme.accent);
    expect(q('.skeleton oss-decay').getAttribute('motif')).toBe(look.motif);
  });

  it('gives different names different looks', () => {
    mount();
    const seen = new Set<string>();
    for (const name of NAMES) {
      type(nameInput(), name);
      seen.add(`${checked('motif')}/${checked('palette')}`);
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it('gives the default look for a blank name', () => {
    mount();
    type(nameInput(), 'Fire extinguisher');
    type(nameInput(), '  ');
    expect(checked('motif')).toBe(DEFAULT_LOOK.motif);
    expect(checked('palette')).toBe(DEFAULT_LOOK.palette);
  });

  it('keeps a motif the visitor picked while the palette still follows the name', () => {
    mount();
    const derived = deriveLook('Fire extinguisher');
    const pick = MOTIF_IDS.find((m) => m !== derived.motif) ?? 'ghost';
    choose('motif', pick);
    type(nameInput(), 'Fire extinguisher');
    expect(checked('motif')).toBe(pick);
    expect(checked('palette')).toBe(derived.palette);
    expect(jsonSpec().theme?.motif).toBe(pick);
    type(nameInput(), 'Driving licence');
    expect(checked('motif')).toBe(pick);
    expect(checked('palette')).toBe(deriveLook('Driving licence').palette);
  });

  it('keeps a palette the visitor picked while the motif still follows the name', () => {
    mount();
    const derived = deriveLook('Fire extinguisher');
    const pick = palettes.map((p) => p.id).find((id) => id !== derived.palette) ?? 'slate';
    choose('palette', pick);
    type(nameInput(), 'Fire extinguisher');
    expect(checked('palette')).toBe(pick);
    expect(checked('motif')).toBe(derived.motif);
    type(nameInput(), 'Driving licence');
    expect(checked('palette')).toBe(pick);
    expect(checked('motif')).toBe(deriveLook('Driving licence').motif);
  });

  it('gives a preset chip the default look for the axes not picked, and never derives from the preset name', () => {
    mount();
    type(nameInput(), 'Fire extinguisher');
    click(q('[data-preset="Gym pass"]'));
    expect(checked('motif')).toBe(DEFAULT_LOOK.motif);
    expect(checked('palette')).toBe(DEFAULT_LOOK.palette);
    choose('motif', 'ghost');
    type(nameInput(), 'Fire extinguisher');
    click(q('[data-preset="Gym pass"]'));
    expect(checked('motif')).toBe('ghost');
    expect(checked('palette')).toBe(DEFAULT_LOOK.palette);
  });

  it('derives the look for a name that arrives from the launcher, as typing does', () => {
    mount({ effects: false, initial: { name: 'Fire extinguisher', raise: false } });
    const look = deriveLook('Fire extinguisher');
    expect(checked('motif')).toBe(look.motif);
    expect(checked('palette')).toBe(look.palette);
    expect(jsonSpec().theme?.motif).toBe(look.motif);
  });

  it('updates the radios in place and keeps the name field focused', () => {
    mount();
    const radioBefore = all<HTMLInputElement>('input[name="motif"]')[0];
    nameInput().focus();
    type(nameInput(), 'Smoke alarm battery');
    expect(all<HTMLInputElement>('input[name="motif"]')[0]).toBe(radioBefore);
    expect(document.activeElement).toBe(nameInput());
  });
});

describe('summon page: where is it kept', () => {
  const places = () => q<HTMLInputElement>('input[name="places"]');
  const chip = (name: string) => all('button.chip').find((b) => b.textContent === name) as HTMLElement;
  const placeField = () => jsonSpec().entity.fields.find((f) => f.key === 'place');

  it('has a labelled optional field with a hint tied to it by aria-describedby', () => {
    mount();
    expect(q(`label[for="${places().id}"]`).textContent).toBe('Where is it kept');
    expect(describedBy(places())).toMatch(/optional/i);
    expect(describedBy(places())).toMatch(/6/);
    expect(describedBy(places())).toMatch(/comma/i);
    expect(places().getAttribute('aria-invalid')).toBe('false');
    expect(all('button.pill')).toHaveLength(1);
  });

  it('starts with the first preset\'s places, and the JSON has the place field and summaryFields', () => {
    mount();
    expect(places().value).toBe('Drawer, Safe, Travel bag');
    expect(placeField()).toMatchObject({ kind: 'enum', label: 'Where' });
    expect(placeField()).not.toHaveProperty('required');
    expect((placeField() as { options: { label: string }[] }).options.map((o) => o.label)).toEqual(['Drawer', 'Safe', 'Travel bag']);
    expect(jsonSpec().entity.summaryFields).toEqual(['place']);
    expect(parseBoneSpec(jsonSpec()).ok).toBe(true);
  });

  it('follows what is typed in the field, live', () => {
    mount();
    type(places(), 'Hallway, Kitchen, Garage');
    expect((placeField() as { options: { label: string }[] }).options.map((o) => o.label)).toEqual(['Hallway', 'Kitchen', 'Garage']);
    type(places(), '');
    expect(placeField()).toBeUndefined();
    expect(jsonSpec().entity.summaryFields).toBeUndefined();
    expect(raise().disabled).toBe(false);
  });

  it('sets the preset\'s places from a chip, and empties them for Car inspection', () => {
    mount();
    click(chip('Gym pass'));
    expect(places().value).toBe('Wallet, Gym bag');
    click(chip('Car inspection'));
    expect(places().value).toBe('');
    expect(placeField()).toBeUndefined();
  });

  it('empties the field, in place, when a name is typed, so a preset\'s places do not carry onto your own thing', () => {
    mount();
    const field = places();
    type(nameInput(), 'Smoke alarm battery');
    expect(places()).toBe(field);
    expect(field.value).toBe('');
    expect(placeField()).toBeUndefined();
  });

  it('leaves the field alone when the visitor edited it before typing a name, until the next chip', () => {
    mount();
    type(places(), 'Hallway, Kitchen');
    type(nameInput(), 'Smoke alarm battery');
    expect(places().value).toBe('Hallway, Kitchen');
    expect((placeField() as { options: unknown[] }).options).toHaveLength(2);
    click(chip('Passport'));
    expect(places().value).toBe('Drawer, Safe, Travel bag');
    type(nameInput(), 'Another thing');
    expect(places().value).toBe('');
  });

  it('shows an error next to the field for more than 6 places, and disables "Raise it" until it is fixed', () => {
    mount();
    type(places(), 'a1, b2, c3, d4, e5, f6, g7');
    expect(places().getAttribute('aria-invalid')).toBe('true');
    expect(describedBy(places())).toContain('Use 6 places or fewer.');
    expect(describedBy(places())).toMatch(/optional/i);
    expect(raise().disabled).toBe(true);
    type(places(), 'a1, b2, c3');
    expect(places().getAttribute('aria-invalid')).toBe('false');
    expect(describedBy(places())).not.toContain('Use 6 places');
    expect(raise().disabled).toBe(false);
  });

  it('reports a place of more than 40 characters on the field, not in the status alone', () => {
    mount();
    type(places(), 'x'.repeat(41));
    expect(describedBy(places())).toContain('40 characters or fewer');
    expect(raise().disabled).toBe(true);
  });

  it('fills the field from the places of a shared link, so raising from the form keeps them', async () => {
    const { buildSpec } = await import('./build-spec');
    const { encodeSpec } = await import('./share');
    const built = buildSpec({
      name: 'Shared thing',
      lifespans: [{ label: 'Shared thing', amount: 2, unit: 'year' }],
      motif: 'ghost',
      palette: 'spectral',
      places: ['Shelf', 'Box'],
    }).spec;
    const payload = await encodeSpec(built as BoneSpec);
    mount({ effects: false, shared: payload });
    await vi.waitFor(() => expect(nameInput().value).toBe('Shared thing'));
    expect(places().value).toBe('Shelf, Box');
    expect((placeField() as { options: { label: string }[] }).options.map((o) => o.label)).toEqual(['Shelf', 'Box']);
    // Typing in the name later does not wipe what the link brought in.
    type(nameInput(), 'Shared thing 2');
    expect(places().value).toBe('Shelf, Box');
  });
});
