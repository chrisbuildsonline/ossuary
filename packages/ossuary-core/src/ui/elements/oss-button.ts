// <oss-button variant="primary|ghost|link|icon" icon? label? short? disabled? block?>: a native button inside.
// A label of two words or more shows its first word (or `short`) when the full label does not fit; the full words stay the name.
import { type GlyphName, glyph, glyphNames } from '../glyphs';
import { OssElement, define, h, svg } from './base';

const variants = ['primary', 'ghost', 'link', 'icon'] as const;
export type ButtonVariant = (typeof variants)[number];

export class OssButton extends OssElement {
  static observedAttributes = ['variant', 'icon', 'label', 'short', 'disabled', 'pressed', 'current'];
  static override delegatesFocus = true;
  static override styles = `
:host { display: inline-flex; vertical-align: middle; }
:host([block]) { display: flex; width: 100%; }
.b {
  display: inline-flex; align-items: center; justify-content: center; gap: var(--s-2);
  width: 100%; min-height: 44px; min-width: 44px; margin: 0; border: 0; cursor: pointer;
  padding: 0 var(--s-5); border-radius: var(--r-pill); background: none; color: var(--text);
  font: var(--t-label); font-weight: 600; white-space: nowrap; text-decoration: none;
  transition: background-color var(--dur-2) var(--ease-out), box-shadow var(--dur-2) var(--ease-out), transform var(--dur-1) var(--ease-out);
}
.b:active:not(:disabled) { transform: scale(.98); }
.primary { min-height: 52px; padding: 0 var(--s-6); background: var(--ink); color: var(--on-ink); }
.primary:hover:not(:disabled) { background: var(--ink-hover); }
.primary:disabled { background: var(--disabled); color: var(--text-2); cursor: not-allowed; }
.ghost { background: var(--surface); box-shadow: var(--shadow-1); padding: 0 var(--s-4); }
.ghost:hover:not(:disabled) { box-shadow: var(--shadow-2); }
.ghost[aria-pressed="true"] { background: var(--accent-tint); color: var(--accent-ink); box-shadow: inset 0 0 0 1.5px var(--accent); }
.link { color: var(--accent); padding: 0 var(--s-2); }
.link:hover { text-decoration: underline; text-underline-offset: 4px; }
.icon { width: 44px; height: 44px; padding: 0; border-radius: 50%; }
.icon:hover { background: var(--surface-sunken); }
.b:disabled { cursor: not-allowed; }
.label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.short { display: none; }
.b[data-short] .short { display: inline; }
.b[data-short] slot { display: none; }
@media (max-width: 899px) { .primary { min-height: 56px; font-size: 16px; } }
`;

  get variant(): ButtonVariant {
    const v = this.getAttribute('variant');
    return (variants as readonly string[]).includes(v ?? '') ? (v as ButtonVariant) : 'ghost';
  }

  override focus(options?: FocusOptions): void {
    this.root.querySelector('button')?.focus(options);
  }

  protected render(): void {
    const icon = this.getAttribute('icon');
    const pressed = this.getAttribute('pressed');
    const slot = h('slot');
    slot.addEventListener('slotchange', () => this.refit());
    const button = h(
      'button',
      {
        class: `b ${this.variant}`,
        type: 'button',
        part: 'control',
        disabled: this.hasAttribute('disabled'),
        'aria-label': this.getAttribute('label'),
        'aria-pressed': pressed,
        'aria-current': this.getAttribute('current'),
      },
      icon && (glyphNames as string[]).includes(icon) ? svg(glyph(icon as GlyphName)) : null,
      h('span', { class: 'label' }, slot),
    );
    this.root.replaceChildren(button);
    this.refit();
  }

  /** Keeps the (hidden until needed) short label in step with the current words. */
  #syncShort(): void {
    const label = this.root.querySelector('.label');
    if (!label) return;
    const text = this.#shortText();
    let el = label.querySelector('.short');
    if (!text) {
      el?.remove();
      return;
    }
    if (!el) {
      // Read, not hidden: while it shows, the slot leaves the accessibility tree instead, so the visible word is read
      // once and is the start of the name (axe label-content-name-mismatch).
      el = h('span', { class: 'short' });
      label.append(el);
    }
    if (el.textContent !== text) el.textContent = text;
  }

  /** The text of the button as a reader gets it: the slotted words on one line. */
  #fullText(): string {
    return (this.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  /** The short label: the `short` attribute, else the first word of a label of two words or more, else none. */
  #shortText(): string {
    const own = this.getAttribute('short')?.trim();
    if (own) return own;
    const words = this.#fullText().split(' ');
    return words.length > 1 ? (words[0] ?? '') : '';
  }

  /** Whether the full label is wider than the room it has. The one measurement, so a test can replace it (no layout in happy-dom). */
  overflows(): boolean {
    const label = this.root.querySelector<HTMLElement>('.label');
    return !!label && label.scrollWidth > label.clientWidth + 1;
  }

  /**
   * Shows the short label while the full one does not fit, and the full one again when it does. The full words stay the
   * accessible name while the short one shows. Clearing and setting happen in one go, so no frame paints between them.
   */
  refit(): void {
    const button = this.root.querySelector('button');
    if (!button) return;
    const explicit = this.hasAttribute('label');
    this.#syncShort();
    const slot = this.root.querySelector('slot');
    button.removeAttribute('data-short');
    slot?.removeAttribute('aria-hidden');
    if (!explicit) button.removeAttribute('aria-label');
    if (!this.root.querySelector('.short')) return;
    if (!this.overflows()) return;
    button.setAttribute('data-short', '');
    slot?.setAttribute('aria-hidden', 'true');
    if (!explicit) button.setAttribute('aria-label', this.#fullText());
  }

  #resize?: ResizeObserver;

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver !== 'function') return;
    this.#resize?.disconnect();
    this.#resize = new ResizeObserver(() => this.refit());
    this.#resize.observe(this);
    void document.fonts?.ready.then(() => this.refit());
  }

  disconnectedCallback(): void {
    this.#resize?.disconnect();
    this.#resize = undefined;
  }
}

define('oss-button', OssButton);

declare global {
  interface HTMLElementTagNameMap {
    'oss-button': OssButton;
  }
}
