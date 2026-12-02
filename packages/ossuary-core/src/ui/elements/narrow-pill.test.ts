// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './oss-button';
import { OssButton } from './oss-button';
import { OssShell } from './oss-shell';

afterEach(() => document.body.replaceChildren());

const phoneBlock = (css: string): string => {
  const start = css.indexOf('@media (max-width: 899px)');
  expect(start).toBeGreaterThan(-1);
  return css.slice(start);
};

describe('the phone primary pill', () => {
  it('has a fixed width, so it can never reach the tabs beside it', () => {
    const phone = phoneBlock(OssShell.styles);
    const rule = /\.primary\s*\{[^}]*\}/.exec(phone)?.[0] ?? '';
    expect(rule).toMatch(/width:\s*160px/);
    expect(rule).toMatch(/max-width:\s*160px/);
    expect(rule).not.toMatch(/min-width:\s*160px/);
    expect(phone).toMatch(/::slotted\(\[slot="primary"\]\)\s*\{[^}]*width:\s*100%/);
  });

  it('keeps its text in a label that is cut with an ellipsis', () => {
    expect(OssButton.styles).toMatch(/\.label\s*\{[^}]*min-width:\s*0/);
    expect(OssButton.styles).toMatch(/\.label\s*\{[^}]*overflow:\s*hidden/);
    expect(OssButton.styles).toMatch(/\.label\s*\{[^}]*text-overflow:\s*ellipsis/);
  });

  it('keeps the full words as the name of the button, with no aria-label', () => {
    const b = document.createElement('oss-button');
    b.setAttribute('variant', 'primary');
    b.textContent = 'Add Smoke alarm battery';
    document.body.append(b);
    const button = b.shadowRoot?.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBeNull();
    const slot = button?.querySelector('.label slot');
    expect(slot).toBeTruthy();
    expect(b.textContent).toBe('Add Smoke alarm battery');
  });

  it('leaves the other variants free to grow', () => {
    const rule = /\.b\s*\{[^}]*\}/.exec(OssButton.styles)?.[0] ?? '';
    expect(rule).not.toMatch(/max-width/);
  });
});
