// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import './oss-note';

afterEach(() => document.body.replaceChildren());

describe('oss-note', () => {
  it('is a polite status line in the page flow with one named action', () => {
    const el = document.createElement('oss-note');
    el.setAttribute('text', 'These are sample items.');
    el.setAttribute('action', 'Clear samples');
    document.body.append(el);
    const box = el.shadowRoot?.querySelector('.note');
    expect(box?.getAttribute('role')).toBe('status');
    expect(box?.textContent).toContain('These are sample items.');
    const heard = vi.fn();
    el.addEventListener('oss-action', heard);
    const button = el.shadowRoot?.querySelector('button') as HTMLButtonElement;
    expect(button.textContent).toBe('Clear samples');
    button.click();
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('turns into an alert with a glyph for tone="error", and its action still fires', () => {
    const el = document.createElement('oss-note');
    el.setAttribute('tone', 'error');
    el.setAttribute('text', 'This file cannot be read.');
    el.setAttribute('action', 'Try again');
    document.body.append(el);
    const box = el.shadowRoot?.querySelector('.note');
    expect(box?.getAttribute('role')).toBe('alert');
    expect(box?.querySelector('.glyph svg')).not.toBeNull();
    expect(box?.querySelector('.glyph')?.getAttribute('aria-hidden')).toBe('true');
    expect(box?.textContent).toContain('This file cannot be read.');
    const heard = vi.fn();
    el.addEventListener('oss-action', heard);
    (el.shadowRoot?.querySelector('button') as HTMLButtonElement).click();
    expect(heard).toHaveBeenCalledTimes(1);
    // Without the tone it stays a quiet status with no glyph.
    el.removeAttribute('tone');
    expect(el.shadowRoot?.querySelector('.note')?.getAttribute('role')).toBe('status');
    expect(el.shadowRoot?.querySelector('.glyph')).toBeNull();
  });

  it('shows its short text as a one-line strip on a phone, and the long text elsewhere', async () => {
    const el = document.createElement('oss-note');
    el.setAttribute('text', 'These are sample items, so you can watch them count down.');
    el.setAttribute('short', 'Sample items');
    el.setAttribute('action', 'Clear samples');
    document.body.append(el);
    const long = el.shadowRoot?.querySelector('.text .long');
    const short = el.shadowRoot?.querySelector('.text .short');
    expect(long?.textContent).toBe('These are sample items, so you can watch them count down.');
    expect(short?.textContent).toBe('Sample items');
    // The short text is visual only on a phone; a screen reader always hears the full sentence.
    expect(short?.getAttribute('aria-hidden')).toBe('true');
    const { OssNote } = await import('./oss-note');
    const phone = OssNote.styles.split('@media (max-width: 599px)')[1] ?? '';
    expect(phone).toMatch(/\.long \{ display: none; \}/);
    expect(phone).toMatch(/flex-wrap: nowrap/);
    expect(OssNote.styles.split('@media')[0]).toMatch(/\.short \{ display: none; \}/);
  });

  it('can be dismissed for this visit without its action', () => {
    const el = document.createElement('oss-note');
    el.setAttribute('text', 'These are sample items.');
    el.setAttribute('action', 'Clear samples');
    el.setAttribute('dismissible', '');
    document.body.append(el);
    const acted = vi.fn();
    const dismissed = vi.fn();
    el.addEventListener('oss-action', acted);
    el.addEventListener('oss-dismiss', dismissed);
    const close = el.shadowRoot?.querySelector('button.dismiss') as HTMLButtonElement;
    expect(close.getAttribute('aria-label')).toBe('Dismiss');
    expect(close.querySelector('svg')).not.toBeNull();
    close.click();
    expect(dismissed).toHaveBeenCalledTimes(1);
    expect(acted).not.toHaveBeenCalled();
    expect(el.hidden).toBe(true);
    // Without the attribute there is no dismiss button.
    el.removeAttribute('dismissible');
    expect(el.shadowRoot?.querySelector('button.dismiss')).toBeNull();
  });

  it('stays in the flow: never fixed or absolutely placed', async () => {
    const { OssNote } = await import('./oss-note');
    expect(OssNote.styles).not.toMatch(/position:\s*(fixed|absolute|sticky)/);
  });
});
