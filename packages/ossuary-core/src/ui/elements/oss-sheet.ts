// <oss-sheet>: add/edit sheet generated from spec fields (hidden ones skipped), with a live preview. Emits oss-save { id?, values } and oss-cancel.
// showText() opens the same sheet around a block of text with action buttons; it emits oss-sheet-action { id } and oss-cancel.
import { type Now, evaluate } from '../../engine/evaluate';
import type { BoneSpec } from '../../schema/bone-spec';
import type { Item } from '../../schema/item';
import type { GlyphName } from '../glyphs';
import { OssElement, define, h } from './base';
import { dialogCss, openModal } from './dialog';
import './oss-button';
import './oss-decay';
import './oss-field';
import type { OssField } from './oss-field';
import './oss-pill';
import { toneCss } from './oss-pill';
import { expiresLine, otherCss, otherLine } from './preview';

/** One foot control of a text sheet: a button that emits its id, or, with `href`, a real link. */
export interface SheetAction {
  id: string;
  label: string;
  icon?: GlyphName;
  href?: string;
  primary?: boolean;
}

export interface SheetText {
  title: string;
  text: string;
  actions: readonly SheetAction[];
}

export class OssSheet extends OssElement {
  static override styles = `
:host { display: contents; }
${dialogCss}
${toneCss}
${otherCss}
.preview {
  display: grid; grid-template-columns: auto 1fr; gap: var(--s-1) var(--s-4); align-items: center;
  padding: var(--s-4); margin-bottom: var(--s-6); border-radius: var(--r-lg); background: var(--surface-sunken);
}
.preview oss-decay { grid-row: span 3; }
.expires { margin: 0; font: var(--t-heading); }
.source { margin: 0; font: var(--t-caption); color: var(--text-3); }
.preview .others { grid-column: 1 / -1; margin-top: var(--s-2); }
form { display: grid; gap: var(--s-5); }
.text {
  margin: 0; padding: var(--s-4); border-radius: var(--r-lg); background: var(--surface-sunken); color: var(--text);
  font: var(--t-body); white-space: pre-wrap; overflow-wrap: anywhere; user-select: text;
}
.text:focus-visible { outline: var(--focus); outline-offset: 2px; }
.status { min-height: 18px; margin: var(--s-3) 0 0; font: var(--t-caption); color: var(--text-2); }
.foot.actions { flex-wrap: wrap; }
.link-button {
  display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 44px; min-height: 44px;
  padding: 0 var(--s-4); border-radius: var(--r-pill); background: var(--surface); box-shadow: var(--shadow-1); color: var(--text);
  font: var(--t-label); font-weight: 600; text-decoration: none; white-space: nowrap;
  transition: box-shadow var(--dur-2) var(--ease-out), transform var(--dur-1) var(--ease-out);
}
.link-button:hover { box-shadow: var(--shadow-2); }
.link-button:active { transform: scale(.98); }
.link-button:focus-visible { outline: var(--focus); outline-offset: 2px; }
`;

  #spec?: BoneSpec;
  #now: Now = { day: '1970-01-01' };
  #values: Item = {};
  #id: string | undefined;
  #release: (() => void) | undefined;

  get spec() {
    return this.#spec;
  }
  set spec(v: BoneSpec | undefined) {
    this.#spec = v;
  }
  get now() {
    return this.#now;
  }
  set now(v: Now) {
    this.#now = v;
  }
  get open(): boolean {
    return this.#release !== undefined;
  }

  protected render(): void {
    // Content is built on show().
  }

  /** Opens for add (no id) or edit (with the item id), seeded with `values`. */
  show(values: Item = {}, id?: string): void {
    const spec = this.#spec;
    if (!spec) return;
    this.#release?.();
    this.#values = { ...values };
    this.#id = id;
    const titleId = 'sheet-title';
    const close = h('oss-button', { variant: 'icon', icon: 'close', label: 'Close' });
    close.addEventListener('click', () => this.cancel());
    const save = h('oss-button', { variant: 'primary' }, 'Save item');
    save.addEventListener('click', () => this.save());
    // Hidden fields get no input; their values stay in #values and are saved.
    const fields = spec.entity.fields.filter((f) => !f.hidden).map((f) => {
      const el = h('oss-field', { 'data-key': f.key });
      Object.assign(el, { field: f, value: this.#values[f.key] });
      return el;
    });
    const form = h('form', { novalidate: true }, fields);
    form.addEventListener('oss-change', (e) => {
      const { key, value } = (e as CustomEvent<{ key: string; value: Item[string] }>).detail;
      if (value === undefined) delete this.#values[key];
      else this.#values[key] = value;
      const field = fields.find((f) => f.field?.key === key);
      if (field) field.error = undefined;
      this.#preview();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.save();
    });
    const dialog = h(
      'dialog',
      { class: 'side', 'aria-labelledby': titleId },
      h('div', { class: 'grabber', 'aria-hidden': 'true' }),
      h('div', { class: 'head' }, h('h2', { id: titleId }, id ? 'Edit item' : (spec.copy?.addLabel ?? 'Add item')), close),
      h('div', { class: 'scroll' }, h('section', { class: 'preview', 'aria-label': 'Preview' }), form),
      h('div', { class: 'foot' }, save),
    );
    this.root.replaceChildren(dialog);
    this.#preview();
    this.#release = openModal(dialog, () => this.cancel(), fields[0]);
  }

  /**
   * Opens the sheet around a block of text (line breaks kept) with one foot control per action. An action without `href`
   * is a button that emits oss-sheet-action { id } and leaves the sheet open; one with `href` is a real link. Focus starts
   * on the first control; Escape and Close emit oss-cancel and give focus back to whatever had it before.
   */
  showText({ title, text, actions }: SheetText): void {
    this.#release?.();
    const titleId = 'sheet-title';
    const close = h('oss-button', { variant: 'icon', icon: 'close', label: 'Close' });
    close.addEventListener('click', () => this.cancel());
    const controls = actions.map((a) => {
      if (a.href !== undefined) return h('a', { class: 'link-button', href: a.href }, a.label);
      const button = h('oss-button', { variant: a.primary ? 'primary' : 'ghost', icon: a.icon }, a.label);
      button.addEventListener('click', () => this.emit('oss-sheet-action', { id: a.id }));
      return button;
    });
    const dialog = h(
      'dialog',
      { class: 'side', 'aria-labelledby': titleId },
      h('div', { class: 'grabber', 'aria-hidden': 'true' }),
      h('div', { class: 'head' }, h('h2', { id: titleId }, title), close),
      h('div', { class: 'scroll' }, h('p', { class: 'text', tabindex: '-1' }, text), h('p', { class: 'status', role: 'status' })),
      h('div', { class: 'foot actions' }, controls),
    );
    this.root.replaceChildren(dialog);
    this.#release = openModal(dialog, () => this.cancel(), controls[0]);
  }

  /** Shows `message` in the status line of an open text sheet (for example "Copied"). */
  say(message: string): void {
    const status = this.open ? this.root.querySelector('.status') : null;
    if (status) status.textContent = message;
  }

  /** Selects the whole text of an open text sheet, so it can be copied by hand. */
  selectText(): void {
    const body = this.open ? this.root.querySelector<HTMLElement>('.text') : null;
    if (!body) return;
    body.focus();
    this.ownerDocument.getSelection()?.selectAllChildren(body);
  }

  /** Validates through the engine. Invalid: errors beside fields and focus on the first. Valid: emits oss-save and closes. */
  save(): void {
    const spec = this.#spec;
    if (!spec) return;
    const r = evaluate(spec, this.#values, this.#now);
    const fields = Array.from(this.root.querySelectorAll('oss-field')) as OssField[];
    if (!r.ok) {
      const errors = new Map<string, string>();
      for (const issue of r.error) {
        const key = issue.path.split(/[.[]/)[0] ?? '';
        if (!errors.has(key)) errors.set(key, issue.message);
      }
      for (const f of fields) f.error = errors.get(f.field?.key ?? '');
      fields.find((f) => f.error)?.focus();
      return;
    }
    this.emit('oss-save', this.#id === undefined ? { values: { ...this.#values } } : { id: this.#id, values: { ...this.#values } });
    this.#close();
  }

  cancel(): void {
    if (!this.open) return;
    this.#close();
    this.emit('oss-cancel');
  }

  #close(): void {
    const release = this.#release;
    this.#release = undefined;
    release?.();
  }

  #preview(): void {
    const spec = this.#spec;
    const box = this.root.querySelector('.preview');
    if (!spec || !box) return;
    const motif = spec.theme?.motif ?? 'hourglass';
    const r = evaluate(spec, this.#values, this.#now);
    if (!r.ok) {
      box.replaceChildren(h('oss-decay', { motif, fraction: 1, tone: 'steady', size: 'm' }), h('p', { class: 'expires' }, 'Fill in the required fields to see the date.'));
      return;
    }
    const e = r.value;
    const primary = e.lifespans[e.primaryIndex];
    if (!primary) return;
    const several = e.lifespans.length > 1;
    const sourceId = primary.trace.find((t) => t.sourceId)?.sourceId;
    const source = spec.sources?.find((s) => s.id === sourceId)?.name;
    box.replaceChildren(
      h('oss-decay', { motif, fraction: primary.fraction, tone: primary.stage.tone, size: 'm' }),
      h('p', { class: 'expires' }, expiresLine(primary, this.#now, several)),
      h('div', {}, h('oss-pill', { tone: primary.stage.tone, label: primary.stage.label })),
    );
    if (source) box.append(h('p', { class: 'source' }, `Based on ${source}`));
    if (several) box.append(h('ul', { class: 'others' }, e.lifespans.filter((_, i) => i !== e.primaryIndex).map((l) => otherLine(l, this.#now))));
  }
}

define('oss-sheet', OssSheet);

declare global {
  interface HTMLElementTagNameMap {
    'oss-sheet': OssSheet;
  }
}
