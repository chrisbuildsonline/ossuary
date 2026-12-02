// The summon page: a form on the left, the app frame and its checks in the middle and the live bone spec on the right.
// This module builds the page and keeps the three in step. The ritual itself (bones, checks, the frame) is ritual.ts,
// handed in as `raise`, so the page can be tested without it. Tokens only: every colour comes from the core stylesheet.
import { type BoneSpec, type Theme } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { type Now } from '../../../../packages/ossuary-core/src/engine/index.ts';
import { h, svg } from '../../../../packages/ossuary-core/src/ui/elements/base.ts';
import '../../../../packages/ossuary-core/src/ui/elements/oss-decay.ts';
import '../../../../packages/ossuary-core/src/ui/elements/oss-mode-toggle.ts';
import { type Download, downloadText } from '../../../../packages/ossuary-core/src/ui/download.ts';
import { type Effect, blurFade, shimmer, startDust } from '../../../../packages/ossuary-core/src/ui/effects/index.ts';
import { glyph, toneGlyph } from '../../../../packages/ossuary-core/src/ui/glyphs.ts';
import { loadDisplayFont } from '../../../../packages/ossuary-core/src/ui/fonts.ts';
import { ensureDocumentTokens } from '../../../../packages/ossuary-core/src/ui/styles.ts';
import { applyTheme } from '../../../../packages/ossuary-core/src/ui/theme.ts';
import { type Motif, type PaletteId, type SummonInput, type Unit, buildSpec, parsePlaces, placesOf } from './build-spec';
import { palettes, presets } from './presets';
import { DEFAULT_LOOK, type Look, deriveLook } from './look';
import { type IntentStorage, cleanName, readSummonParams, takeRaise } from './params';
import { loadSpec } from './saved';
import { runRitual } from './ritual';
import { decodeSpec, encodeSpec, inputFromSpec, readSharePayload, shareLink } from './share';

/** The pieces of the page the ritual moves things between. */
export interface SummonParts {
  /** The grid that holds the three panels. The flying bones live in a layer over it. */
  page: HTMLElement;
  form: HTMLFormElement;
  /** Disabled while the ritual runs, so the form cannot change under it. */
  fields: HTMLFieldSetElement;
  /** The JSON panel: where the bones fly from. */
  json: HTMLElement;
  /** The app frame: where they land, and the host of the border light. */
  frame: HTMLElement;
  skeleton: HTMLElement;
  /** The five places a bone lands: top bar, headline, two cards and the pill. */
  slots: HTMLElement[];
  iframe: HTMLIFrameElement;
  /** The heading above the frame. Focus moves here when the app starts. */
  heading: HTMLElement;
  /** The three checks: a list that is also a polite live region (role="status" would take away its list role). */
  checks: HTMLOListElement;
  /** Where messages that are not a check (storage blocked, the frame did not load) go. */
  notes: HTMLElement;
  bones: HTMLElement;
  ownTab: HTMLAnchorElement;
  /** "Open full screen": the running app in this tab, so it fills the window. Shown with `ownTab`. */
  fullScreen: HTMLAnchorElement;
}

export interface SummonDeps {
  /** Runs the ritual for a valid spec. The page keeps the form shut until it settles. */
  raise?: (spec: BoneSpec, parts: SummonParts) => Promise<unknown>;
  download?: Download;
  /** Called with the theme of every valid spec, so the page can load its display face. */
  onTheme?: (theme: Theme) => void;
  /** False in a test that does not want dust, shimmer and the entrance. */
  effects?: boolean;
  /** From the launcher's name box (requirement 27): a name to fill as if typed, and whether to start the ritual after load. */
  initial?: { name: string; raise: boolean };
  /** Whether a spec is already saved under this id on the device. Default: the saved specs in local storage. */
  isSaved?: (id: string) => boolean;
  /** Where "Copy share link" writes. Default: the browser clipboard. `null` is a browser with none. */
  clipboard?: { writeText(text: string): Promise<void> } | null;
  /** Makes the share payload. Default: `encodeSpec`. A test passes one that finds the spec too large. */
  encode?: typeof encodeSpec;
  /** The payload of a shared link (`#spec=...`, requirement 35). It only fills the form: it never raises or writes anything. */
  shared?: string;
}

export interface SummonPage {
  readonly parts: SummonParts;
  /** The spec the form builds right now, or nothing while it is not valid. */
  spec(): BoneSpec | undefined;
  /** Removes the effects and listeners the page added. */
  stop(): void;
}

interface Row {
  label: string;
  amount: string;
  unit: Unit;
}
interface FormState {
  name: string;
  lifespans: Row[];
  motif: Motif;
  palette: PaletteId;
  /** "Where is it kept", as typed: places separated by commas. */
  places: string;
}
interface Errors {
  name?: string;
  places?: string;
  rows: { label?: string; amount?: string; unit?: string }[];
}

const MAX_LIFESPANS = 4;
/** The length lifespan 1 takes when a name is typed: neutral, not the length of whichever preset was shown. */
const NEUTRAL_LENGTH: { amount: string; unit: Unit } = { amount: '1', unit: 'year' };
/** Labels offered to "Add a lifespan", in order. Four names for at most three added rows, so one is always free. */
const DEFAULT_LABELS = ['Renewal', 'Reminder', 'Grace period', 'Review'] as const;
/** The first default label that no row uses (any case). */
const nextLabel = (used: readonly string[]): string => {
  const taken = new Set(used.map((l) => l.trim().toLowerCase()));
  return DEFAULT_LABELS.find((l) => !taken.has(l.toLowerCase())) ?? DEFAULT_LABELS[0];
};
const UNITS: readonly (readonly [Unit, string])[] = [
  ['day', 'days'],
  ['week', 'weeks'],
  ['month', 'months'],
  ['year', 'years'],
];
const MOTIFS: readonly (readonly [Motif, string])[] = [
  ['candle', 'Candle'],
  ['ghost', 'Ghost'],
  ['hourglass', 'Hourglass'],
];

const toRows = (lifespans: readonly { label: string; amount: number; unit: Unit }[]): Row[] =>
  lifespans.map((l) => ({ label: l.label, amount: String(l.amount), unit: l.unit }));

/** The builder's input for the current form. An amount that is not a number reaches buildSpec as NaN and is reported there. */
const inputOf = (s: FormState): SummonInput => ({
  name: s.name,
  lifespans: s.lifespans.map((l) => ({ label: l.label, amount: Number(l.amount), unit: l.unit })),
  motif: s.motif,
  palette: s.palette,
  places: parsePlaces(s.places),
});

/** Sorts the builder's `path: message` issues onto the fields they belong to. Issues with no field stay in the status. */
function fieldErrors(issues: readonly string[], rows: number): Errors {
  const errors: Errors = { rows: Array.from({ length: rows }, () => ({})) };
  for (const issue of issues) {
    const at = issue.indexOf(': ');
    if (at < 0) continue;
    const path = issue.slice(0, at);
    const message = issue.slice(at + 2);
    if (path === 'name' || path === 'id') errors.name ??= message;
    if (path === 'places') errors.places ??= message;
    const row = /^lifespans\[(\d+)\]\.(label|amount|unit)$/.exec(path);
    if (row) {
      const target = errors.rows[Number(row[1])];
      const key = row[2] as 'label' | 'amount' | 'unit';
      if (target) target[key] ??= message;
    }
  }
  return errors;
}

let uid = 0;

/** A text field with its label above it and a place for its error. */
function field(labelText: string, control: HTMLElement, error: HTMLElement): HTMLElement {
  return h('div', { class: 'field' }, h('label', { class: 'field-label', for: control.id }, labelText), control, error);
}

const errorLine = (id: string): HTMLElement => h('p', { class: 'error', id, hidden: true }, svg(glyph('alert')), h('span'));

/** Shows or clears an error under a control, wired to it with aria-describedby. `keep` is a description that stays either way (a hint). */
function setError(control: HTMLElement, error: HTMLElement, message: string | undefined, keep?: string): void {
  const text = error.querySelector('span');
  if (message === undefined) {
    error.hidden = true;
    if (text) text.textContent = '';
    if (keep) control.setAttribute('aria-describedby', keep);
    else control.removeAttribute('aria-describedby');
    control.setAttribute('aria-invalid', 'false');
    return;
  }
  if (text) text.textContent = message;
  error.hidden = false;
  control.setAttribute('aria-describedby', keep ? `${keep} ${error.id}` : error.id);
  control.setAttribute('aria-invalid', 'true');
}

export function renderSummon(root: HTMLElement, deps: SummonDeps = {}): SummonPage {
  const doc = root.ownerDocument;
  const first = presets[0];
  const state: FormState = {
    name: first?.name ?? '',
    lifespans: toRows(first?.lifespans ?? []),
    motif: first?.motif ?? 'candle',
    palette: palettes[0]?.id ?? 'ember',
    places: (first?.places ?? []).join(', '),
  };
  let spec: BoneSpec | undefined;
  /** The preset chip that is pressed: the one last clicked, until the name is typed in. */
  let pressed: string | undefined = first?.name;
  /** Whether the first lifespan's label follows the name: until the visitor edits that label. */
  let followName = first ? first.lifespans[0]?.label === first.name : true;
  /** Whether the visitor has changed lifespan 1's length or unit since the last preset. A typed name resets it until then. */
  let lengthTouched = false;
  /** Whether the visitor has edited "Where is it kept" since the last preset. A typed name empties it until then. */
  let placesTouched = false;
  /** Whether the visitor has picked a motif or a palette themselves. A pick wins for the rest of the visit, per axis. */
  let motifPicked = false;
  let palettePicked = false;
  let busy = false;
  let json = '';
  const fx: Effect[] = [];
  let shine: Effect | undefined;

  // ---- the form ------------------------------------------------------------------------------------------------------
  const nameId = `summon-name-${++uid}`;
  const nameInput = h('input', {
    id: nameId,
    name: 'name',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    class: 'control',
    'aria-invalid': 'false',
  });
  nameInput.value = state.name;
  const nameError = errorLine(`${nameId}-error`);

  // "Where is it kept": optional, comma-separated. A hint stays tied to the field next to any error.
  const placesId = `${nameId}-places`;
  const placesHintId = `${placesId}-hint`;
  const placesInput = h('input', {
    id: placesId,
    name: 'places',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    class: 'control',
    'aria-invalid': 'false',
    'aria-describedby': placesHintId,
  });
  placesInput.value = state.places;
  const placesError = errorLine(`${placesId}-error`);
  const placesHint = h('p', { class: 'hint', id: placesHintId }, 'Optional. Up to 6 places, separated by commas, like Hallway, Kitchen, Garage.');
  const placesField = h(
    'div',
    { class: 'field' },
    h('label', { class: 'field-label', for: placesId }, 'Where is it kept'),
    placesInput,
    placesHint,
    placesError,
  );

  const chips = h(
    'div',
    { class: 'chips', role: 'group', 'aria-labelledby': `${nameId}-presets` },
    presets.map((p) => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', 'data-preset': p.name }, p.name)),
  );

  const rowsBox = h('div', { class: 'lifespans' });
  const addButton = h('button', { type: 'button', class: 'ghost add-lifespan' }, svg(glyph('plus')), 'Add a lifespan');

  const radio = (name: string, value: string, label: string, lead: Node | null, checked: boolean): HTMLElement => {
    const input = h('input', { type: 'radio', name, value, id: `${name}-${value}` });
    input.checked = checked;
    return h('label', { class: 'choice', for: input.id }, input, lead, h('span', { class: 'choice-label' }, label));
  };
  const motifs = h(
    'fieldset',
    { class: 'group' },
    h('legend', { class: 'field-label' }, 'Motif'),
    h(
      'div',
      { class: 'choices motifs' },
      MOTIFS.map(([value, label]) =>
        radio('motif', value, label, h('oss-decay', { motif: value, tone: 'steady', fraction: '0.6', size: 's' }), value === state.motif),
      ),
    ),
  );
  const swatches = h(
    'fieldset',
    { class: 'group' },
    h('legend', { class: 'field-label' }, 'Palette'),
    h(
      'div',
      { class: 'choices palettes' },
      palettes.map((p) => {
        const dot = h('span', { class: 'dot', 'aria-hidden': 'true' });
        if (p.theme.accent) dot.style.setProperty('--swatch', p.theme.accent);
        return radio('palette', p.id, p.name, dot, p.id === state.palette);
      }),
    ),
  );

  const raiseButton = h('button', { type: 'submit', class: 'pill' }, 'Raise it');
  const fields = h(
    'fieldset',
    { class: 'fields' },
    field('What expires?', nameInput, nameError),
    h('div', { class: 'presets' }, h('p', { class: 'field-label', id: `${nameId}-presets` }, 'Or start from'), chips),
    h('div', { class: 'group lifespan-group' }, h('p', { class: 'field-label' }, 'How long it lasts'), rowsBox, addButton),
    placesField,
    motifs,
    swatches,
  );
  const form = h('form', { class: 'form', novalidate: true }, fields, h('div', { class: 'raise' }, raiseButton));

  // ---- the frame -----------------------------------------------------------------------------------------------------
  const skName = h('span', { class: 'sk-name' });
  const skPill = h('div', { class: 'sk-pill sk-slot', 'data-slot': 'pill' });
  const skeletonCard = (tone: string, fraction: string, slot: string): HTMLElement =>
    h(
      'div',
      { class: 'sk-card sk-slot', 'data-slot': slot },
      h('oss-decay', { motif: state.motif, tone, fraction, size: 's' }),
      h('span', { class: 'sk-lines' }, h('span', { class: 'sk-line' }), h('span', { class: 'sk-line short' })),
    );
  const skeleton = h(
    'div',
    { class: 'skeleton', 'aria-hidden': 'true' },
    h('div', { class: 'sk-bar sk-slot', 'data-slot': 'bar' }, svg(glyph('bone')), skName),
    h('div', { class: 'sk-title sk-slot', 'data-slot': 'title' }, h('span', { class: 'sk-line wide' }), h('span', { class: 'sk-line' })),
    h('div', { class: 'sk-cards' }, skeletonCard('urgent', '0.3', 'card-1'), skeletonCard('fresh', '0.8', 'card-2')),
    skPill,
  );
  // The frame element is made here and attached by the ritual when the app starts, so a page that never raises
  // an app never loads a second document.
  const iframe = h('iframe', { class: 'app', title: 'Your app' });
  const frame = h('div', { class: 'frame', 'data-state': 'idle' }, skeleton);

  const heading = h('h2', { id: `frame-heading-${uid}`, tabindex: '-1' }, 'Your app');
  const checks = h('ol', { class: 'checks', 'aria-live': 'polite', 'aria-label': 'Checks' });
  const notes = h('div', { class: 'notes' });
  const ownTab = h('a', { class: 'link own-tab', target: '_blank', rel: 'noopener noreferrer', hidden: true }, 'Open in its own tab');
  const fullScreen = h('a', { class: 'link full-screen', hidden: true }, 'Open full screen');
  const downloadButton = h('button', { type: 'button', class: 'ghost download' }, svg(glyph('archive')), 'Download bone.json');
  // Shown with "Open in its own tab" (the ritual shows and hides that link; see the observer below), never before a raise.
  const shareButton = h('button', { type: 'button', class: 'ghost share', hidden: true }, svg(glyph('arrow')), 'Copy share link');
  const shareLine = h('p', { class: 'share-line', role: 'status' });
  const shareManual = h('div', { class: 'share-manual' });
  const ritualPanel = h(
    'section',
    { class: 'panel ritual', id: 'panel-ritual', 'aria-labelledby': heading.id },
    h('p', { class: 'eyebrow' }, '2 · Your app'),
    heading,
    frame,
    checks,
    notes,
    h(
      'div',
      { class: 'actions' },
      fullScreen,
      ownTab,
      shareButton,
      downloadButton,
    ),
    shareLine,
    shareManual,
    h('p', { class: 'hint' }, 'Want it as a folder? Download the spec and run ', h('code', {}, 'bun run bone-forge'), ' to scaffold it.'),
  );

  // ---- the JSON ------------------------------------------------------------------------------------------------------
  const status = h('div', { class: 'status', id: 'spec-status', role: 'status' });
  const code = h('code');
  const pre = h('pre', { class: 'json', role: 'region', 'aria-label': 'Bone spec JSON', tabindex: '0' }, code);
  const jsonPanel = h(
    'section',
    { class: 'panel json-panel', id: 'panel-json', 'aria-labelledby': 'json-heading' },
    h(
      'div',
      { class: 'panel-body' },
      h('p', { class: 'eyebrow' }, '3 · The spec'),
      h('h2', { id: 'json-heading' }, 'Bone spec'),
      status,
      pre,
    ),
  );

  const formPanel = h(
    'section',
    { class: 'panel form-panel', id: 'panel-form', 'aria-labelledby': 'form-heading' },
    h('p', { class: 'eyebrow' }, '1 · Describe it'),
    h('h2', { id: 'form-heading' }, 'Name it'),
    form,
  );

  const bones = h('div', { class: 'bones', 'aria-hidden': 'true' });
  const grid = h('div', { class: 'summon-grid' }, formPanel, ritualPanel, jsonPanel, bones);

  const top = h(
    'header',
    { class: 'top' },
    h('a', { class: 'brand', href: 'index.html' }, svg(glyph('bone')), 'Ossuary'),
    h('div', { class: 'top-end' }, h('oss-mode-toggle'), h('a', { class: 'link', href: 'index.html' }, 'All apps')),
  );
  const main = h(
    'main',
    { class: 'summon' },
    h(
      'div',
      { class: 'summon-intro' },
      h('h1', {}, 'Raise a new app'),
      h('p', { class: 'lede' }, 'Name a thing that expires. Its bone spec builds itself, then runs as a real app on this device.'),
    ),
    grid,
  );
  root.replaceChildren(top, main);

  const parts: SummonParts = {
    page: grid,
    form,
    fields,
    json: jsonPanel,
    frame,
    skeleton,
    slots: [...skeleton.querySelectorAll<HTMLElement>('.sk-slot')],
    iframe,
    heading,
    checks,
    notes,
    bones,
    ownTab,
    fullScreen,
  };

  // ---- keeping the three in step -------------------------------------------------------------------------------------
  const rowControls: { label: HTMLElement; labelError: HTMLElement; amount: HTMLElement; amountError: HTMLElement; unit: HTMLSelectElement }[] = [];

  function renderRows(): void {
    rowControls.length = 0;
    const errors = fieldErrors(buildSpec(inputOf(state)).issues, state.lifespans.length);
    rowsBox.replaceChildren(
      ...state.lifespans.map((row, i) => {
        const base = `${nameId}-l${i}`;
        const label = h('input', { id: `${base}-label`, name: 'label', type: 'text', autocomplete: 'off', class: 'control', 'aria-invalid': 'false' });
        label.value = row.label;
        const amount = h('input', {
          id: `${base}-amount`,
          name: 'amount',
          type: 'number',
          inputmode: 'numeric',
          min: '1',
          max: '999',
          step: '1',
          class: 'control',
          'aria-invalid': 'false',
        });
        amount.value = row.amount;
        const unit = h(
          'select',
          { id: `${base}-unit`, name: 'unit', class: 'control' },
          UNITS.map(([value, plural]) => h('option', { value }, plural)),
        );
        unit.value = row.unit;
        const labelError = errorLine(`${base}-label-error`);
        const amountError = errorLine(`${base}-amount-error`);
        const remove = h(
          'button',
          { type: 'button', class: 'remove', 'aria-label': `Remove lifespan ${i + 1}` },
          svg(glyph('minus')),
        );
        remove.disabled = state.lifespans.length <= 1;

        label.addEventListener('input', () => {
          row.label = label.value;
          // The first label is the visitor's own once they have edited it.
          if (i === 0) followName = false;
          refresh();
        });
        amount.addEventListener('input', () => {
          row.amount = amount.value;
          if (i === 0) lengthTouched = true;
          refresh();
        });
        unit.addEventListener('change', () => {
          row.unit = unit.value as Unit;
          if (i === 0) lengthTouched = true;
          refresh();
        });
        remove.addEventListener('click', () => {
          state.lifespans.splice(i, 1);
          if (i === 0) {
            followName = false;
            lengthTouched = true;
          }
          renderRows();
          refresh();
          rowsBox.querySelector<HTMLInputElement>('input[name="label"]')?.focus();
        });
        const el = h(
          'fieldset',
          { class: 'lifespan' },
          h('legend', {}, `Lifespan ${i + 1}`),
          field('Label', label, labelError),
          h(
            'div',
            { class: 'row-line' },
            field('Length', amount, amountError),
            field('Unit', unit, h('span')),
            remove,
          ),
        );
        // Remembered, so refresh() can update the errors without rebuilding the row (and losing focus while typing).
        rowControls[i] = { label, labelError, amount, amountError, unit };
        const own = errors.rows[i];
        setError(label, labelError, own?.label);
        setError(amount, amountError, own?.amount);
        return el;
      }),
    );
    addButton.hidden = state.lifespans.length >= MAX_LIFESPANS;
  }

  function renderStatus(issues: readonly string[]): void {
    if (issues.length === 0) {
      status.replaceChildren(h('span', { class: 'status-pill tone-fresh' }, svg(toneGlyph('fresh')), 'Valid bone spec'));
      return;
    }
    status.replaceChildren(
      h('span', { class: 'status-pill tone-urgent' }, svg(toneGlyph('urgent')), 'Not valid yet'),
      h('ul', { class: 'issues' }, issues.map((issue) => h('li', {}, issue))),
    );
  }

  function syncControls(): void {
    raiseButton.disabled = busy || spec === undefined;
    fields.disabled = busy;
    downloadButton.disabled = spec === undefined;
    const want = deps.effects !== false && !raiseButton.disabled;
    if (want && !shine) shine = shimmer(raiseButton);
    else if (!want && shine) {
      shine.stop();
      shine = undefined;
    }
  }

  function refresh(): void {
    const result = buildSpec(inputOf(state));
    spec = result.spec;
    const errors = fieldErrors(result.issues, state.lifespans.length);
    setError(nameInput, nameError, errors.name);
    setError(placesInput, placesError, errors.places, placesHintId);
    state.lifespans.forEach((_, i) => {
      const controls = rowControls[i];
      const own = errors.rows[i];
      if (!controls) return;
      setError(controls.label, controls.labelError, own?.label);
      setError(controls.amount, controls.amountError, own?.amount);
    });
    renderStatus(result.issues);
    if (spec) {
      json = JSON.stringify(spec, null, 2);
      code.textContent = json;
      applyTheme(frame, spec.theme);
      if (spec.theme) deps.onTheme?.(spec.theme);
      for (const decay of skeleton.querySelectorAll('oss-decay')) decay.setAttribute('motif', state.motif);
      skName.textContent = spec.name;
      skPill.textContent = spec.copy?.addLabel ?? 'Add one';
    } else {
      json = '';
      code.textContent = 'The bone spec appears here once the form is valid.';
    }
    for (const chip of chips.querySelectorAll<HTMLElement>('.chip')) chip.setAttribute('aria-pressed', String(chip.dataset.preset === pressed));
    syncControls();
  }

  // ---- events --------------------------------------------------------------------------------------------------------
  /** Gives each axis the visitor has not picked the look's value, and ticks the matching radio in place (no rebuild, no lost focus). */
  function applyLook(look: Look): void {
    if (!motifPicked) {
      state.motif = look.motif;
      const radio = motifs.querySelector<HTMLInputElement>(`input[value="${look.motif}"]`);
      if (radio) radio.checked = true;
    }
    if (!palettePicked) {
      state.palette = look.palette;
      const radio = swatches.querySelector<HTMLInputElement>(`input[value="${look.palette}"]`);
      if (radio) radio.checked = true;
    }
  }

  nameInput.addEventListener('input', () => {
    state.name = nameInput.value;
    // Typing your own name gives it its own look, from the name, unless the visitor has picked that part themselves.
    applyLook(deriveLook(state.name));
    // Typing your own name leaves the preset behind, even when the words happen to match it.
    pressed = undefined;
    // The first label follows the name while it is untouched, and holds its last words when the name is emptied.
    const first = state.lifespans[0];
    if (followName && first && state.name.trim() !== '') {
      first.label = state.name;
      const control = rowControls[0]?.label as HTMLInputElement | undefined;
      if (control) control.value = state.name;
    }
    // A preset's length (Passport's 10 years) is not the length of your own thing: start from the neutral one, in place.
    if (!lengthTouched && first) {
      first.amount = NEUTRAL_LENGTH.amount;
      first.unit = NEUTRAL_LENGTH.unit;
      const controls = rowControls[0];
      if (controls) {
        (controls.amount as HTMLInputElement).value = NEUTRAL_LENGTH.amount;
        controls.unit.value = NEUTRAL_LENGTH.unit;
      }
    }
    // A preset's places (the passport's drawer) are not the places of your own thing: empty them, in place, until the visitor edits them.
    if (!placesTouched && state.places !== '') {
      state.places = '';
      placesInput.value = '';
    }
    refresh();
  });
  placesInput.addEventListener('input', () => {
    state.places = placesInput.value;
    placesTouched = true;
    refresh();
  });
  chips.addEventListener('click', (e) => {
    const chip = (e.target as Element).closest<HTMLElement>('.chip');
    const preset = presets.find((p) => p.name === chip?.dataset.preset);
    if (!preset) return;
    // A preset sets the name and the lifespans. The motif and the palette stay as the visitor chose them.
    state.name = preset.name;
    state.lifespans = toRows(preset.lifespans);
    pressed = preset.name;
    lengthTouched = false;
    state.places = (preset.places ?? []).join(', ');
    placesInput.value = state.places;
    placesTouched = false;
    followName = preset.lifespans[0]?.label === preset.name;
    applyLook(DEFAULT_LOOK);
    nameInput.value = state.name;
    renderRows();
    refresh();
  });
  addButton.addEventListener('click', () => {
    if (state.lifespans.length >= MAX_LIFESPANS) return;
    state.lifespans.push({ label: nextLabel(state.lifespans.map((l) => l.label)), amount: '1', unit: 'year' });
    renderRows();
    refresh();
    // The new label is selected, so typing replaces it.
    const added = rowsBox.querySelector<HTMLInputElement>('.lifespan:last-child input[name="label"]');
    added?.focus();
    added?.select();
  });
  for (const group of [motifs, swatches]) {
    group.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.name === 'motif') {
        state.motif = input.value as Motif;
        motifPicked = true;
      }
      if (input.name === 'palette') {
        state.palette = input.value as PaletteId;
        palettePicked = true;
      }
      refresh();
    });
  }
  const download = deps.download ?? downloadText;
  downloadButton.addEventListener('click', () => {
    if (spec) download('bone.json', `${json}\n`, 'application/json');
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void raise();
  });

  // ---- sharing: "Copy share link" (requirement 35) -------------------------------------------------------------------
  /** The spec last handed to the ritual: what the link shares, even when the form has been edited since. */
  let raised: BoneSpec | undefined;
  const clearShare = (): void => {
    shareLine.textContent = '';
    shareManual.replaceChildren();
  };
  /** The link in a read-only field, selected, for a browser that will not let the page copy it. */
  const showManual = (link: string): void => {
    const id = `${nameId}-share-link`;
    const field = h('input', { id, class: 'control share-field', type: 'text', readonly: true });
    field.value = link;
    shareManual.replaceChildren(h('label', { class: 'field-label', for: id }, 'Share link, to copy by hand'), field);
    field.focus();
    field.select();
  };
  shareButton.addEventListener('click', () => {
    const target = raised;
    if (!target) return;
    void (async () => {
      clearShare();
      const payload = await (deps.encode ?? encodeSpec)(target);
      if (payload === undefined) {
        shareLine.textContent = 'This app is too large to share as a link. Download bone.json instead.';
        return;
      }
      const link = shareLink(doc.location?.href ?? 'http://localhost/', payload);
      const clipboard = deps.clipboard === undefined ? globalThis.navigator?.clipboard : deps.clipboard;
      try {
        if (!clipboard) throw new Error('no clipboard');
        await clipboard.writeText(link);
        shareLine.textContent = 'Link copied. Anyone who opens it can raise this app on their own device.';
      } catch {
        shareLine.textContent = 'Your browser blocked copying. Copy the link below by hand.';
        showManual(link);
      }
    })();
  });
  // The ritual shows "Open in its own tab" when the app runs and hides it when it resets (it owns that link), so the
  // share button follows that one attribute: no raise, no button.
  const followOwnTab = (): void => {
    shareButton.hidden = ownTab.hidden || raised === undefined;
  };
  const watchOwnTab = new MutationObserver(followOwnTab);
  watchOwnTab.observe(ownTab, { attributes: true, attributeFilter: ['hidden'] });

  async function raise(): Promise<void> {
    if (busy || !spec) return;
    busy = true;
    raised = spec;
    clearShare();
    syncControls();
    try {
      await deps.raise?.(spec, parts);
    } catch {
      // The ritual reports its own failure in the checks list. Whatever happened, the form is editable again.
    } finally {
      busy = false;
      syncControls();
    }
  }

  // The frame is another document, so it reads the mode once on load. Follow a switch made on this page.
  const onMode = (): void => {
    try {
      const inner = iframe.contentDocument?.documentElement;
      if (inner && doc.documentElement.dataset.mode) inner.dataset.mode = doc.documentElement.dataset.mode;
    } catch {
      // A frame that is not ours to read keeps its own mode.
    }
  };
  doc.addEventListener('oss-mode', onMode);

  renderRows();
  refresh();

  // Started from the launcher's name box: the name goes in as if it was typed, so the rules of typing apply (no chip pressed,
  // label 1 follows it, length 1 year). With raise=1 and a valid spec the ritual then starts by itself once the page has loaded.
  let cancelStart: (() => void) | undefined;
  const initialName = cleanName(deps.initial?.name ?? '');
  if (deps.initial && initialName !== '') {
    nameInput.value = initialName;
    nameInput.dispatchEvent(new Event('input'));
    const saved = spec ? (deps.isSaved ?? ((id: string) => loadSpec(id) !== undefined))(spec.id) : false;
    if (deps.initial.raise && spec && saved) {
      // An app is already kept under this name: never replace it by itself. Offer to open it; "Raise it" still replaces it.
      const open = h('a', { class: 'link open-saved', href: `summoned.html?app=${encodeURIComponent(spec.id)}` }, 'Open it');
      formPanel.prepend(h('p', { class: 'saved-note', role: 'status' }, `${initialName} is already raised on this device. `, open));
    } else if (deps.initial.raise && spec) {
      const win = doc.defaultView;
      const begin = (): void => {
        cancelStart = undefined;
        void raise();
      };
      const soon = (): void => {
        const timer = setTimeout(begin, 0);
        cancelStart = () => clearTimeout(timer);
      };
      if (doc.readyState === 'complete' || !win) soon();
      else {
        const onLoad = (): void => soon();
        win.addEventListener('load', onLoad, { once: true });
        cancelStart = () => win.removeEventListener('load', onLoad);
      }
    }
  }

  // A shared link (requirement 35): decode it and only fill the form. Nothing here raises, writes storage or opens a database,
  // and the app is made from the form's own buildSpec when the visitor presses "Raise it".
  let stopped = false;
  const applyShared = (input: SummonInput, decoded: BoneSpec): void => {
    state.name = input.name;
    state.lifespans = toRows(input.lifespans);
    state.motif = input.motif;
    state.palette = input.palette;
    // `inputFromSpec` (share.ts) knows nothing of places, so they come from the decoded spec's own "place" field.
    state.places = placesOf(decoded).join(', ');
    placesInput.value = state.places;
    placesTouched = true;
    // The shared values are the visitor's picks for this visit: typing in the name no longer rewrites them.
    motifPicked = true;
    palettePicked = true;
    lengthTouched = true;
    followName = false;
    pressed = undefined;
    nameInput.value = state.name;
    for (const [group, value] of [[motifs, state.motif], [swatches, state.palette]] as const) {
      const radio = group.querySelector<HTMLInputElement>(`input[value="${value}"]`);
      if (radio) radio.checked = true;
    }
    renderRows();
    refresh();
    const kept = spec ? (deps.isSaved ?? ((id: string) => loadSpec(id) !== undefined))(spec.id) : false;
    const note = h(
      'p',
      { class: 'saved-note shared-note', role: 'status' },
      kept
        ? `Shared with you: ${input.name}. It is already raised on this device. Press Raise it to replace it. `
        : `Shared with you: ${input.name}. Press Raise it to make it on this device.`,
    );
    if (kept && spec) note.append(h('a', { class: 'link open-saved', href: `summoned.html?app=${encodeURIComponent(spec.id)}` }, 'Open it'));
    formPanel.querySelector('.shared-note')?.remove();
    formPanel.prepend(note);
  };
  if (deps.shared !== undefined) {
    void decodeSpec(deps.shared).then((decoded) => {
      const input = stopped || !decoded ? undefined : inputFromSpec(decoded);
      if (input && decoded) applyShared(input, decoded);
    });
  }

  if (deps.effects !== false) {
    fx.push(startDust(doc.body));
    fx.push(blurFade([formPanel, ritualPanel, jsonPanel], { step: 90 }));
  }

  return {
    parts,
    spec: () => spec,
    stop() {
      cancelStart?.();
      cancelStart = undefined;
      stopped = true;
      doc.removeEventListener('oss-mode', onMode);
      watchOwnTab.disconnect();
      shine?.stop();
      shine = undefined;
      for (const effect of fx.splice(0)) effect.stop();
    },
  };
}

/** The page's clock, as the engine's `Now`: the local day and the minute of that day. The one place the page reads the time. */
export function nowOf(date: Date): Now {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return { day: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, minuteOfDay: date.getHours() * 60 + date.getMinutes() };
}

/**
 * Reads the launcher's name and raise flag from the address, once: when there is a name, the query is then removed from the
 * address bar, so a reload or a copied address shows the plain form and never raises a second time.
 */
export function takeSummonParams(
  win: Pick<Window, 'location' | 'history'>,
  intent: IntentStorage | null = sessionIntent(),
): { name: string; raise: boolean } | undefined {
  const found = readSummonParams(win.location.search);
  if (!found) return undefined;
  // Only the launcher in this tab can ask for a raise (a one-time session intent); an address alone only prefills.
  const raise = takeRaise(intent, found.name);
  try {
    win.history.replaceState(null, '', win.location.pathname);
  } catch {
    // An address that cannot be rewritten still gave us the name.
  }
  return { name: found.name, raise };
}

/**
 * Reads a shared link's payload (`#spec=...`) from the address, once, and removes the hash from the address bar whether or
 * not the payload turns out to decode, so a reload or a copied address shows the plain form. Any other hash is left alone.
 */
export function takeSharedPayload(win: Pick<Window, 'location' | 'history'>): string | undefined {
  const { hash, pathname, search } = win.location;
  if (!hash.startsWith('#spec=')) return undefined;
  const payload = readSharePayload(hash);
  try {
    win.history.replaceState(null, '', pathname + search);
  } catch {
    // An address that cannot be rewritten still gave us the payload.
  }
  return payload;
}

/** This tab's session storage, or nothing when it is blocked. */
function sessionIntent(): IntentStorage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** The entry of summon.html: the core tokens, the faces, then the page. The page registers no service worker. */
export function startSummon(root: HTMLElement, deps: SummonDeps = {}): SummonPage {
  ensureDocumentTokens();
  void loadDisplayFont('inter');
  const shared = deps.shared ?? takeSharedPayload(window);
  // A shared link only fills the form, so the launcher's ?name= path (and its session intent) is not read at all next to one.
  const initial = shared !== undefined ? undefined : (deps.initial ?? takeSummonParams(window));
  return renderSummon(root, {
    onTheme: (theme) => void loadDisplayFont(theme.display),
    raise: (spec, parts) => runRitual(spec, parts, { now: () => nowOf(new Date()) }),
    ...deps,
    ...(initial ? { initial } : {}),
    ...(shared !== undefined ? { shared } : {}),
  });
}
