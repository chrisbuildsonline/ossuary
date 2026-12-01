// <oss-note text action tone="error"?>: a quiet status line in the page flow with one action. Unlike a toast it never
// floats over content, so it suits a message that stays while the user looks at the list (the first-visit samples).
// tone="error" makes it an alert with a glyph, for a problem the user can retry in place.
// short="..." is the text a phone shows, so the note shrinks to a one-line strip there (a screen reader still hears the
// full text). dismissible adds a close button that hides the note for this visit and emits oss-dismiss.
import { glyph } from '../glyphs';
import { OssElement, define, h, svg } from './base';

export class OssNote extends OssElement {
  static observedAttributes = ['text', 'action', 'tone', 'short', 'dismissible'];
  static override styles = `
:host { display: block; }
.note {
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2) var(--s-4); padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
  border-radius: var(--r-md); background: var(--surface-sunken); box-shadow: inset 0 0 0 1px var(--line);
}
.text { flex: 1 1 220px; min-width: 0; font: var(--t-label); color: var(--text-2); }
.glyph { display: flex; color: var(--error); }
.error .text { color: var(--text); }
button {
  min-height: 44px; padding: 0 var(--s-4); border: 0; border-radius: var(--r-pill); background: var(--surface); color: var(--text);
  font: var(--t-label); font-weight: 600; cursor: pointer; box-shadow: var(--shadow-1);
  transition: box-shadow var(--dur-2) var(--ease-out);
}
button:hover { box-shadow: var(--shadow-2); }
.short { display: none; }
button.dismiss {
  display: grid; place-items: center; width: 44px; min-height: 44px; padding: 0; background: none; box-shadow: none; color: var(--text-2);
}
button.dismiss:hover { color: var(--text); box-shadow: none; }
@media (max-width: 599px) {
  .note.has-short { flex-wrap: nowrap; gap: var(--s-2); padding: var(--s-1) var(--s-1) var(--s-1) var(--s-4); }
  .has-short .text { flex: 1 1 auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .has-short .long { display: none; }
  .has-short .short { display: inline; }
  .has-short button:not(.dismiss) { flex: none; padding: 0 var(--s-3); }
}
`;

  protected render(): void {
    const action = this.getAttribute('action');
    const button = action ? h('button', { type: 'button' }, action) : null;
    button?.addEventListener('click', () => this.emit('oss-action'));
    const error = this.getAttribute('tone') === 'error';
    const mark = error ? h('span', { class: 'glyph', 'aria-hidden': 'true' }, svg(glyph('alert'))) : null;
    const short = this.getAttribute('short');
    const text = short
      ? h('span', { class: 'text' }, h('span', { class: 'long' }, this.getAttribute('text') ?? ''), h('span', { class: 'short', 'aria-hidden': 'true' }, short))
      : h('span', { class: 'text' }, this.getAttribute('text') ?? '');
    const dismiss = this.hasAttribute('dismissible') ? h('button', { type: 'button', class: 'dismiss', 'aria-label': 'Dismiss' }, svg(glyph('close'))) : null;
    dismiss?.addEventListener('click', () => {
      this.hidden = true;
      this.emit('oss-dismiss');
    });
    const classes = ['note', error ? 'error' : '', short ? 'has-short' : ''].filter(Boolean).join(' ');
    this.root.replaceChildren(h('div', { class: classes, role: error ? 'alert' : 'status' }, mark, text, button, dismiss));
  }
}

define('oss-note', OssNote);

declare global {
  interface HTMLElementTagNameMap {
    'oss-note': OssNote;
  }
}
