// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tones } from '../../schema/stages';
import './oss-button';
import './oss-decay';
import { OssDecay } from './oss-decay';
import './oss-pill';

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function mount<T extends HTMLElement>(html: string): T {
  const box = document.createElement('div');
  box.innerHTML = html;
  document.body.append(box);
  return box.firstElementChild as T;
}

describe('oss-button', () => {
  it('renders a native button with the variant and the slotted label', () => {
    const el = mount('<oss-button variant="primary">Add widget</oss-button>');
    const button = el.shadowRoot?.querySelector('button');
    expect(button).toBeTruthy();
    expect(button?.classList.contains('primary')).toBe(true);
    expect(button?.querySelector('slot')).toBeTruthy();
    expect(el.textContent).toBe('Add widget');
  });

  it('defaults to ghost, passes disabled through and focuses the inner button', () => {
    const el = mount('<oss-button disabled>Later</oss-button>');
    const button = el.shadowRoot?.querySelector('button') as HTMLButtonElement;
    expect(button.classList.contains('ghost')).toBe(true);
    expect(button.disabled).toBe(true);
    el.removeAttribute('disabled');
    el.focus();
    expect(el.shadowRoot?.activeElement).toBe(el.shadowRoot?.querySelector('button'));
  });

  it('gives icon buttons a name and a glyph, and links accent text', () => {
    const icon = mount('<oss-button variant="icon" icon="close" label="Close"></oss-button>');
    const b = icon.shadowRoot?.querySelector('button');
    expect(b?.getAttribute('aria-label')).toBe('Close');
    expect(b?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    const link = mount('<oss-button variant="link">or import a list</oss-button>');
    expect(link.shadowRoot?.querySelector('button')?.classList.contains('link')).toBe(true);
  });

  it('keeps every variant at 44px or more and the primary pill at 52px', () => {
    const el = mount('<oss-button variant="primary">Go</oss-button>');
    const css = el.shadowRoot?.adoptedStyleSheets.map((s) => Array.from(s.cssRules, (r) => r.cssText).join('\n')).join('\n') ?? '';
    expect(css).toMatch(/min-height:\s*44px/);
    expect(css).toMatch(/min-width:\s*44px/);
    expect(css).toMatch(/\.primary\s*\{[^}]*min-height:\s*52px/);
  });
});

describe('oss-pill', () => {
  it.each(tones)('shows the %s label as text with a hidden glyph and the tone colours', (tone) => {
    const el = mount(`<oss-pill tone="${tone}" label="Stage word"></oss-pill>`);
    const pill = el.shadowRoot?.querySelector('.pill');
    expect(pill?.classList.contains(`tone-${tone}`)).toBe(true);
    expect(pill?.textContent?.trim()).toBe('Stage word');
    expect(pill?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('sets the label as text, never markup, and updates on change', () => {
    const el = mount('<oss-pill tone="soon"></oss-pill>');
    el.setAttribute('label', '<b>bold</b>');
    expect(el.shadowRoot?.querySelector('b')).toBeNull();
    expect(el.shadowRoot?.textContent).toContain('<b>bold</b>');
    el.setAttribute('tone', 'urgent');
    expect(el.shadowRoot?.querySelector('.pill')?.classList.contains('tone-urgent')).toBe(true);
  });
});

describe('oss-decay', () => {
  it('is hidden from assistive technology and draws the motif with a quantised fraction', () => {
    const el = mount('<oss-decay motif="candle" fraction="0.512" tone="soon" size="m"></oss-decay>');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    const svg = el.shadowRoot?.querySelector('svg');
    expect(svg?.getAttribute('data-motif')).toBe('candle');
    expect(svg?.getAttribute('data-fraction')).toBe('0.5');
    expect(svg?.getAttribute('data-tone')).toBe('soon');
    expect(svg?.getAttribute('width')).toBe('48');
  });

  it('follows the stage mood and redraws on change, defaulting to the hourglass', () => {
    const el = mount('<oss-decay fraction="1" tone="fresh" size="s"></oss-decay>');
    expect(el.shadowRoot?.querySelector('svg')?.getAttribute('data-motif')).toBe('hourglass');
    el.setAttribute('motif', 'ghost');
    el.setAttribute('tone', 'urgent');
    const svg = el.shadowRoot?.querySelector('svg');
    expect(svg?.getAttribute('data-motif')).toBe('ghost');
    expect(svg?.getAttribute('data-eyes')).toBe('worried');
  });

  it('accepts property values and ignores unknown motifs', () => {
    const el = mount('<oss-decay></oss-decay>') as HTMLElement & { fraction: number; motif: string; tone: string };
    el.motif = 'nope';
    el.fraction = 0.25;
    el.tone = 'dead';
    const svg = el.shadowRoot?.querySelector('svg');
    expect(svg?.getAttribute('data-motif')).toBe('hourglass');
    expect(svg?.getAttribute('data-fraction')).toBe('0.25');
  });
});

describe('oss-decay: the hourglass interaction', () => {
  const glass = (attrs = 'fraction="0.5" tone="soon"') => mount<OssDecay>(`<oss-decay motif="hourglass" ${attrs} size="m"></oss-decay>`);
  const press = (el: Element) => el.dispatchEvent(new Event('pointerup', { bubbles: true }));
  const reduce = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)', addEventListener() {}, removeEventListener() {} }));

  it('draws grains in the neck, hidden at rest and falling only on hover or idle', () => {
    const el = glass();
    expect(el.shadowRoot?.querySelectorAll('.grains.down .grain')).toHaveLength(3);
    const css = OssDecay.styles;
    expect(css).toMatch(/\.grains\s*\{[^}]*opacity:\s*0/);
    expect(css).toMatch(/:host\(\[idle\]\) \.grain\b[^{]*\{[^}]*animation:\s*grain/);
    expect(css).toMatch(/:host\(:hover\) \.grain\b[^{]*\{[^}]*animation:\s*grain/);
    expect(css).toMatch(/@keyframes grain\b/);
  });

  it('draws no grains for a dead glass, and its sand never moves', () => {
    const el = glass('fraction="0.5" tone="dead"');
    expect(el.shadowRoot?.querySelector('.grains')).toBeNull();
    expect(OssDecay.styles).toMatch(/\.tone-dead \.sand\s*\{[^}]*animation:\s*none/);
    el.setAttribute('enter', '');
    press(el);
    expect(el.hasAttribute('turned')).toBe(false);
    expect(el.hasAttribute('drain')).toBe(false);
  });

  it('drains the sand from full to its fraction on first load, with the candle timing', () => {
    const el = glass('fraction="0.25" tone="soon" enter');
    expect(el.style.getPropertyValue('--drain-top')).toBe('4');
    const css = OssDecay.styles;
    expect(css).toMatch(/:host\(\[enter\]\) \.sand\.top[^{]*\{[^}]*animation:\s*drain-top 1\.2s var\(--ease-out\) both/);
    expect(css).toMatch(/:host\(\[enter\]\) \.sand\.bottom[^{]*\{[^}]*animation:\s*drain-bottom 1\.2s var\(--ease-out\) both/);
    expect(css).toMatch(/animation-delay:\s*var\(--enter-delay, 0ms\)/);
    expect(css).toMatch(/@keyframes drain-top\s*\{\s*from\s*\{\s*transform:\s*scaleY\(var\(--drain-top/);
    expect(css).toMatch(/@keyframes drain-bottom\s*\{\s*from\s*\{\s*transform:\s*scaleY\(0\)/);
  });

  it('sets no drain size for the candle or the ghost', () => {
    for (const motif of ['candle', 'ghost']) {
      const el = mount<OssDecay>(`<oss-decay motif="${motif}" fraction="0.5" tone="soon"></oss-decay>`);
      expect(el.style.getPropertyValue('--drain-top')).toBe('');
      expect(el.shadowRoot?.querySelector('.grains, .sand')).toBeNull();
    }
  });

  it('turns over on a press and replays the drain, and a second press turns it back', () => {
    const el = glass();
    const before = el.shadowRoot?.querySelector('svg')?.outerHTML;
    press(el);
    expect(el.hasAttribute('turned')).toBe(true);
    expect(el.hasAttribute('drain')).toBe(true);
    expect(OssDecay.styles).toMatch(/:host\(\[turned\]\) \.motif-hourglass\s*\{[^}]*rotate\(180deg\)/);
    expect(OssDecay.styles).toMatch(/:host\(\[drain\]\) \.sand\.top[^{]*\{[^}]*animation:\s*drain-top/);
    press(el);
    expect(el.hasAttribute('turned')).toBe(false);
    expect(el.hasAttribute('drain')).toBe(true);
    expect(el.shadowRoot?.querySelector('svg')?.outerHTML).toBe(before);
  });

  it('changes no value on a press: fraction, tone, text and events stay as they were', () => {
    const el = glass();
    const events: string[] = [];
    for (const t of ['change', 'input', 'oss-open', 'oss-action']) el.addEventListener(t, () => events.push(t));
    press(el);
    expect(el.getAttribute('fraction')).toBe('0.5');
    expect(el.getAttribute('tone')).toBe('soon');
    expect(el.shadowRoot?.querySelector('svg')?.getAttribute('data-fraction')).toBe('0.5');
    expect(events).toEqual([]);
  });

  it('ignores a press on a candle or a ghost', () => {
    for (const motif of ['candle', 'ghost']) {
      const el = mount<OssDecay>(`<oss-decay motif="${motif}" fraction="0.5" tone="soon"></oss-decay>`);
      press(el);
      expect(el.hasAttribute('turned')).toBe(false);
      expect(el.hasAttribute('drain')).toBe(false);
    }
  });

  it('stays hidden from assistive technology, with no role and no tab stop, also after a press', () => {
    const el = glass();
    press(el);
    for (const node of [el, el.shadowRoot?.querySelector('svg')]) {
      expect(node?.getAttribute('aria-hidden')).toBe('true');
      expect(node?.hasAttribute('role')).toBe(false);
      expect(node?.hasAttribute('tabindex')).toBe(false);
    }
    expect(el.shadowRoot?.querySelector('a, button, input, [tabindex]')).toBeNull();
  });

  it('draws it still under reduced motion: no turn, no replay, no drain size', () => {
    reduce();
    const el = glass('fraction="0.5" tone="soon" enter idle');
    press(el);
    expect(el.hasAttribute('turned')).toBe(false);
    expect(el.hasAttribute('drain')).toBe(false);
    expect(el.style.getPropertyValue('--drain-top')).toBe('');
    expect(el.shadowRoot?.querySelector('svg')?.getAttribute('data-fraction')).toBe('0.5');
  });

  it('stops listening when it leaves the page', () => {
    const el = glass();
    el.remove();
    press(el);
    expect(el.hasAttribute('turned')).toBe(false);
  });
});
