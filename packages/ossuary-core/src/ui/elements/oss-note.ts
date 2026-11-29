// <oss-note text action>: a quiet status line in the page flow with one action. Unlike a toast it never floats
// over content, so it suits a message that stays while the user looks at the list (the first-visit samples).
import { OssElement, define, h } from './base';

export class OssNote extends OssElement {
  static observedAttributes = ['text', 'action'];
  static override styles = `
:host { display: block; }
.note {
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2) var(--s-4); padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
  border-radius: var(--r-md); background: var(--surface-sunken); box-shadow: inset 0 0 0 1px var(--line);
}
.text { flex: 1 1 220px; min-width: 0; font: var(--t-label); color: var(--text-2); }
button {
  min-height: 44px; padding: 0 var(--s-4); border: 0; border-radius: var(--r-pill); background: var(--surface); color: var(--text);
  font: var(--t-label); font-weight: 600; cursor: pointer; box-shadow: var(--shadow-1);
  transition: box-shadow var(--dur-2) var(--ease-out);
}
button:hover { box-shadow: var(--shadow-2); }
`;

  protected render(): void {
    const action = this.getAttribute('action');
    const button = action ? h('button', { type: 'button' }, action) : null;
    button?.addEventListener('click', () => this.emit('oss-action'));
    this.root.replaceChildren(h('div', { class: 'note', role: 'status' }, h('span', { class: 'text' }, this.getAttribute('text') ?? ''), button));
  }
}

define('oss-note', OssNote);

declare global {
  interface HTMLElementTagNameMap {
    'oss-note': OssNote;
  }
}
