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

  it('stays in the flow: never fixed or absolutely placed', async () => {
    const { OssNote } = await import('./oss-note');
    expect(OssNote.styles).not.toMatch(/position:\s*(fixed|absolute|sticky)/);
  });
});
