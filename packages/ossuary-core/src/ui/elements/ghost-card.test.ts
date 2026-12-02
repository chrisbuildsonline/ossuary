// @vitest-environment happy-dom
// The ended card stands out (requirement 32): a clearer ghost, with tokens only, the words at full strength and
// the pill kept. The gutter and first-load keyframes and the reduced-motion rules stay as they were.
import { afterEach, describe, expect, it } from 'vitest';
import { now, widget, widgets } from '../../testing/ui-fixtures';
import './oss-item';
import { OssItem } from './oss-item';

afterEach(() => document.body.replaceChildren());

const css = OssItem.styles;
/** The body of the first rule whose selector is exactly `selector`. */
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css)?.[1] ?? '';
};

describe('the ghost card', () => {
  it('draws a dashed outline in the brightest muted text token, keeping the 1.5px border so nothing moves', () => {
    const ghost = rule('.card.ghost');
    expect(ghost).toMatch(/border-color:\s*var\(--text-3\)/);
    expect(ghost).toMatch(/border-style:\s*dashed/);
    expect(ghost).not.toMatch(/--line-strong/);
    expect(rule('.card')).toMatch(/border:\s*1\.5px solid transparent/);
  });

  it('gives the ghost a faint milky body from --text-3, not an empty hole', () => {
    expect(rule('.card.ghost')).toMatch(/background:\s*color-mix\(in srgb,\s*var\(--text-3\)\s*3%,\s*transparent\)/);
  });

  it('uses tokens only: no colour literal in the ghost rules', () => {
    for (const selector of ['.card.ghost', '.ghost oss-decay', '.ghost .value']) {
      expect(rule(selector), selector).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|rgba\(|hsl\(/i);
    }
  });

  it('greys the motif and fades only the decoration, never a word', () => {
    expect(rule('.ghost oss-decay')).toMatch(/opacity:\s*\.55/);
    expect(rule('.ghost oss-decay')).toMatch(/grayscale\(1\)/);
    const ghostRules = css.split('\n').filter((line) => /\.ghost\b/.test(line) && !/oss-decay/.test(line) && !/^\s*\/\*/.test(line));
    for (const line of ghostRules) expect(line, line).not.toMatch(/(^|[\s{;])opacity\s*:/);
  });

  it('keeps the gutter and first-load keyframes and adds none for the ghost', () => {
    expect(css).toContain('@keyframes to-ghost');
    expect(css).toContain('@keyframes gutter-drain');
    expect(css.match(/@keyframes /g)).toHaveLength(10);
  });

  it('keeps the dead stage pill with its word and glyph on the card', () => {
    const dead = widgets().find((e) => e.evaluation.lifespans[e.evaluation.primaryIndex]?.stage.tone === 'dead');
    expect(dead).toBeDefined();
    const card = document.createElement('oss-item') as OssItem;
    card.setAttribute('variant', 'card');
    document.body.append(card);
    Object.assign(card, { spec: widget, now, values: dead?.values, evaluation: dead?.evaluation });
    const link = card.shadowRoot?.querySelector('a.card');
    expect(link?.classList.contains('ghost')).toBe(true);
    const pill = card.shadowRoot?.querySelector('oss-pill');
    expect(pill?.getAttribute('tone')).toBe('dead');
    expect(pill?.getAttribute('label')).toBeTruthy();
    expect(pill?.shadowRoot?.querySelector('.pill svg')).not.toBeNull();
  });
});
