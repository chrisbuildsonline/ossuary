// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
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

  it('keeps the full words as the name of the button while the label fits, with no aria-label', () => {
    const b = document.createElement('oss-button');
    b.setAttribute('variant', 'primary');
    b.textContent = 'Add Smoke alarm battery';
    document.body.append(b);
    const button = b.shadowRoot?.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBeNull();
    expect(button?.hasAttribute('data-short')).toBe(false);
    const slot = button?.querySelector('.label slot');
    expect(slot).toBeTruthy();
    expect(b.textContent).toBe('Add Smoke alarm battery');
  });

  it('leaves the other variants free to grow', () => {
    const rule = /\.b\s*\{[^}]*\}/.exec(OssButton.styles)?.[0] ?? '';
    expect(rule).not.toMatch(/max-width/);
  });
});

describe('the short label (requirement 33)', () => {
  const overflow = (value: boolean) => vi.spyOn(OssButton.prototype, 'overflows').mockReturnValue(value);
  const make = (text: string, attrs: Record<string, string> = {}): OssButton => {
    const b = document.createElement('oss-button') as OssButton;
    b.setAttribute('variant', 'primary');
    for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
    b.textContent = text;
    document.body.append(b);
    return b;
  };
  const button = (b: OssButton) => b.shadowRoot?.querySelector('button') as HTMLButtonElement;
  const short = (b: OssButton) => b.shadowRoot?.querySelector('.short');

  afterEach(() => vi.restoreAllMocks());

  it('hides the short label by default and hides the slot only while it shows', () => {
    expect(OssButton.styles).toMatch(/\.short\s*\{[^}]*display:\s*none/);
    expect(OssButton.styles).toMatch(/\.b\[data-short\]\s+\.short\s*\{[^}]*display:\s*(inline|block)/);
    expect(OssButton.styles).toMatch(/\.b\[data-short\]\s+slot\s*\{[^}]*display:\s*none/);
  });

  it('shows the first word when the full label does not fit, and keeps the full words as the name', () => {
    overflow(true);
    const b = make('Add Fire extinguisher');
    expect(button(b).hasAttribute('data-short')).toBe(true);
    expect(short(b)?.textContent).toBe('Add');
    expect(button(b).getAttribute('aria-label')).toBe('Add Fire extinguisher');
    expect(b.textContent).toBe('Add Fire extinguisher');
  });

  it('reads its visible words once, inside the name (axe label-in-name): the hidden slot leaves the tree, the short word stays', () => {
    overflow(true);
    const b = make('Returned or replaced');
    const slot = b.shadowRoot?.querySelector('slot') as HTMLSlotElement;
    expect(slot.getAttribute('aria-hidden')).toBe('true');
    expect(short(b)?.hasAttribute('aria-hidden')).toBe(false);
    expect(button(b).getAttribute('aria-label')).toBe('Returned or replaced');
    expect(button(b).getAttribute('aria-label')?.startsWith(short(b)?.textContent ?? '?')).toBe(true);
    // Back at full width, the slot is read again.
    vi.spyOn(OssButton.prototype, 'overflows').mockReturnValue(false);
    b.refit();
    expect(slot.hasAttribute('aria-hidden')).toBe(false);
  });

  it('shows the full label and drops the aria-label again when it fits after a resize', () => {
    const spy = overflow(true);
    const b = make('Add Fire extinguisher');
    expect(button(b).hasAttribute('data-short')).toBe(true);
    spy.mockReturnValue(false);
    b.refit();
    expect(button(b).hasAttribute('data-short')).toBe(false);
    expect(button(b).getAttribute('aria-label')).toBeNull();
    spy.mockReturnValue(true);
    b.refit();
    expect(button(b).hasAttribute('data-short')).toBe(true);
  });

  it('never shortens a label that fits', () => {
    overflow(false);
    const b = make('Add Passport');
    expect(button(b).hasAttribute('data-short')).toBe(false);
    expect(button(b).getAttribute('aria-label')).toBeNull();
  });

  it('prefers the short attribute to the first word', () => {
    overflow(true);
    const b = make('Add Fire extinguisher', { short: 'Go' });
    expect(short(b)?.textContent).toBe('Go');
    expect(button(b).getAttribute('aria-label')).toBe('Add Fire extinguisher');
  });

  it('gives a one-word label no short form', () => {
    overflow(true);
    const b = make('Save');
    expect(button(b).hasAttribute('data-short')).toBe(false);
    expect(button(b).getAttribute('aria-label')).toBeNull();
  });

  it('keeps an explicit label attribute as the name', () => {
    overflow(true);
    const b = make('Add Fire extinguisher', { label: 'Add a fire extinguisher' });
    expect(button(b).getAttribute('aria-label')).toBe('Add a fire extinguisher');
    b.refit();
    expect(button(b).getAttribute('aria-label')).toBe('Add a fire extinguisher');
  });

  it('follows a change of the text', () => {
    const spy = overflow(false);
    const b = make('Add Passport');
    spy.mockReturnValue(true);
    b.textContent = 'Add Fire extinguisher';
    b.refit();
    expect(short(b)?.textContent).toBe('Add');
    expect(button(b).getAttribute('aria-label')).toBe('Add Fire extinguisher');
  });

  it('watches its size while connected and stops when removed', () => {
    const observed: string[] = [];
    class FakeObserver {
      observe() {
        observed.push('observe');
      }
      disconnect() {
        observed.push('disconnect');
      }
    }
    vi.stubGlobal('ResizeObserver', FakeObserver);
    const b = make('Add Fire extinguisher');
    expect(observed).toContain('observe');
    b.remove();
    expect(observed).toContain('disconnect');
    vi.unstubAllGlobals();
  });
});
