// <pr-add-food>: the add sheet. It opens on the food search (common foods first), because a food decides the shelf
// life; picking one closes it and re-emits pr-pick { food } for the item sheet.
import { dialogCss, openModal } from '@ossuary/core/ui';
import type { Food } from '../data/foodkeeper';
import './pr-food-search';
import type { PrFoodSearch } from './pr-food-search';

const css = `
:host { display: contents; }
${dialogCss}
.intro { margin: 0 0 var(--s-5); font: var(--t-body); color: var(--text-2); }
@media (max-width: 899px) { .side { height: 88dvh; } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`;

let styles: CSSStyleSheet | undefined;

export class PrAddFood extends HTMLElement {
  foods: readonly Food[] = [];
  suggestions: readonly Food[] = [];
  heading = 'Add food';
  #release: (() => void) | undefined;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    if (!styles) {
      styles = new CSSStyleSheet();
      styles.replaceSync(css);
    }
    root.adoptedStyleSheets = [styles];
  }

  get open(): boolean {
    return this.#release !== undefined;
  }

  show(): void {
    const root = this.shadowRoot as ShadowRoot;
    this.#release?.();
    const close = document.createElement('oss-button');
    Object.entries({ variant: 'icon', icon: 'close', label: 'Close' }).forEach(([k, v]) => close.setAttribute(k, v));
    close.addEventListener('click', () => this.close());
    const search = document.createElement('pr-food-search') as PrFoodSearch;
    search.setAttribute('inline', '');
    search.foods = this.foods;
    search.suggestions = this.suggestions;
    search.addEventListener('pr-pick', () => this.close());

    const dialog = document.createElement('dialog');
    dialog.className = 'side';
    dialog.setAttribute('aria-labelledby', 'add-title');
    const grabber = Object.assign(document.createElement('div'), { className: 'grabber' });
    grabber.setAttribute('aria-hidden', 'true');
    const head = Object.assign(document.createElement('div'), { className: 'head' });
    head.append(Object.assign(document.createElement('h2'), { id: 'add-title', textContent: this.heading }), close);
    const intro = Object.assign(document.createElement('p'), {
      className: 'intro',
      textContent: `Pick the food and its shelf life comes from USDA FoodKeeper (${this.foods.length} foods).`,
    });
    const scroll = Object.assign(document.createElement('div'), { className: 'scroll' });
    scroll.append(intro, search);
    dialog.append(grabber, head, scroll);
    root.replaceChildren(dialog);
    this.#release = openModal(dialog, () => this.close(), search);
  }

  close(): void {
    const release = this.#release;
    this.#release = undefined;
    release?.();
  }
}

if (!customElements.get('pr-add-food')) customElements.define('pr-add-food', PrAddFood);

declare global {
  interface HTMLElementTagNameMap {
    'pr-add-food': PrAddFood;
  }
}
