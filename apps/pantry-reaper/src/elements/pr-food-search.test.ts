// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './pr-food-search';

describe('pr-food-search', () => {
  it('has a placeholder short enough to show whole in a 390 px phone field', () => {
    const el = document.createElement('pr-food-search');
    document.body.append(el);
    const input = el.shadowRoot?.querySelector('input') ?? el.querySelector('input');
    const placeholder = input?.getAttribute('placeholder') ?? '';
    expect(placeholder).toMatch(/^Search foods/);
    // About 26 characters of the label font fit beside the icon at 390 px.
    expect(placeholder.length).toBeLessThanOrEqual(26);
  });
});
