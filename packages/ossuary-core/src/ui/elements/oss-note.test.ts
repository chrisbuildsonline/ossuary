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

  it('stays in the flow: never fixed or absolutely placed', async () => {
    const { OssNote } = await import('./oss-note');
    expect(OssNote.styles).not.toMatch(/position:\s*(fixed|absolute|sticky)/);
  });
});
