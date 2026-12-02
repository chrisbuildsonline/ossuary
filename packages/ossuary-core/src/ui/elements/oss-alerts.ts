// <oss-alerts>: the opt-in switch for stage alerts, in the shell's top bar (slot="actions"). A 44px button with a bell and,
// from 900px, its state in words. A hint panel under it gives the state again and the honest limits. It asks for
// nothing until it is pressed, and it is not a live region: the app announces a change through its toast.
import type { Alerts } from '../../alerts/runner';
import type { AlertsState } from '../../alerts/types';
import { glyph } from '../glyphs';
import { OssElement, define, h, nextId, svg } from './base';

/** The one line of limits. There is no push server and no background work, so nothing fires while the app is closed. */
export const ALERTS_LIMITS =
  'Works while the app is open in a tab or an app window. When it is closed nothing is sent, and the next open catches up. For a warning while it is closed, use Add to calendar.';

const words: Record<AlertsState, string> = {
  off: 'Warn me',
  on: 'Warnings on',
  blocked: 'Warnings blocked',
  unsupported: 'Warnings unavailable',
};

const stateLine: Record<AlertsState, string> = {
  off: 'Warnings are off.',
  on: 'Warnings are on.',
  blocked: 'Blocked in browser settings.',
  unsupported: 'This browser has no notifications.',
};

export class OssAlerts extends OssElement {
  static override delegatesFocus = true;
  static override styles = `
:host { position: relative; display: inline-flex; }
button {
  display: inline-flex; align-items: center; justify-content: center; gap: var(--s-2); min-width: 44px; height: 44px; padding: 0 var(--s-3);
  margin: 0; border: 0; border-radius: var(--r-pill); background: none; color: var(--text-2); font: var(--t-label); cursor: pointer;
}
button:hover { background: var(--surface-sunken); color: var(--text); }
:host([data-state="on"]) button { color: var(--accent-ink); }
button[aria-disabled="true"] { cursor: default; }
button svg { flex: none; }
.panel { display: none; position: absolute; z-index: 20; top: 100%; right: 0; padding-top: var(--s-2); width: min(320px, calc(100vw - var(--s-8))); }
:host(:hover) .panel, :host(:focus-within) .panel, .panel[data-open] { display: block; }
.card { display: grid; gap: var(--s-2); padding: var(--s-3) var(--s-4); background: var(--surface); border-radius: var(--r-md); box-shadow: var(--shadow-3); font: var(--t-caption); color: var(--text-2); text-align: left; }
.card p { margin: 0; }
.card .state { color: var(--text); font-weight: 600; }
@media (max-width: 899px) {
  button { width: 44px; padding: 0; }
  .word { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
`;

  #alerts?: Alerts;
  #unsubscribe?: () => void;
  #open = false;
  #id = nextId('oss-alerts-hint');

  get alerts(): Alerts | undefined {
    return this.#alerts;
  }
  set alerts(value: Alerts | undefined) {
    this.#unsubscribe?.();
    this.#alerts = value;
    this.#subscribe();
    this.update();
  }

  #subscribe(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = this.isConnected ? this.#alerts?.subscribe(() => this.update()) : undefined;
  }

  #onOutside = (e: Event): void => {
    if (this.#open && !e.composedPath().includes(this)) this.#close();
  };

  #onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.#open) this.#close();
  };

  #close(): void {
    this.#open = false;
    this.update();
  }

  override connectedCallback(): void {
    this.ownerDocument.addEventListener('pointerdown', this.#onOutside);
    this.addEventListener('keydown', this.#onKey);
    this.#subscribe();
    super.connectedCallback();
  }

  disconnectedCallback(): void {
    this.ownerDocument.removeEventListener('pointerdown', this.#onOutside);
    this.removeEventListener('keydown', this.#onKey);
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
  }

  override focus(options?: FocusOptions): void {
    this.root.querySelector('button')?.focus(options);
  }

  async #press(): Promise<void> {
    const alerts = this.#alerts;
    if (!alerts) return;
    const before = alerts.state();
    this.#open = true;
    if (before === 'unsupported' || before === 'blocked') return this.update();
    const after = await alerts.toggle();
    this.update();
    if (after !== before) this.emit('oss-alerts', { state: after });
  }

  protected render(): void {
    const alerts = this.#alerts;
    if (!alerts) {
      this.removeAttribute('data-state');
      this.root.replaceChildren();
      return;
    }
    const state = alerts.state();
    this.setAttribute('data-state', state);
    const focused = this.root.activeElement?.tagName === 'BUTTON';
    const disabled = state === 'blocked' || state === 'unsupported';
    const button = h(
      'button',
      { type: 'button', 'aria-describedby': this.#id, 'aria-disabled': disabled ? 'true' : null },
      svg(glyph('bell')),
      h('span', { class: 'word' }, words[state]),
    );
    button.addEventListener('click', () => void this.#press());
    this.root.replaceChildren(
      button,
      h('div', { class: 'panel', id: this.#id, 'data-open': this.#open }, h('div', { class: 'card' }, h('p', { class: 'state' }, stateLine[state]), h('p', {}, ALERTS_LIMITS))),
    );
    if (focused) button.focus();
  }
}

define('oss-alerts', OssAlerts);

declare global {
  interface HTMLElementTagNameMap {
    'oss-alerts': OssAlerts;
  }
}
