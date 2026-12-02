// @vitest-environment happy-dom
// showText: the core sheet around a block of text, with actions. No spec is needed.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deepActiveElement, tabbables } from '../a11y/focus-trap';
import './oss-sheet';
import type { OssSheet, SheetAction } from './oss-sheet';

afterEach(() => document.body.replaceChildren());

const q = (el: Element, sel: string) => el.shadowRoot?.querySelector(sel) ?? null;
const qa = (el: Element, sel: string) => Array.from(el.shadowRoot?.querySelectorAll(sel) ?? []);
const key = (target: Element, k: string) => target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true, cancelable: true }));

const text = 'Hello,\n\nFirst paragraph.\nSecond line.';
const actions: SheetAction[] = [
  { id: 'copy', label: 'Copy', primary: true },
  { id: 'mail', label: 'Email', href: 'mailto:?subject=A%20b&body=C%0AD' },
  { id: 'cal', label: 'Add to calendar', icon: 'calendar' },
];

function textSheet(): { el: OssSheet; opener: HTMLButtonElement } {
  const opener = document.createElement('button');
  // No spec is set: a text sheet does not need one.
  const el = document.createElement('oss-sheet') as OssSheet;
  document.body.append(opener, el);
  opener.focus();
  el.showText({ title: 'Note title', text, actions });
  return { el, opener };
}

describe('oss-sheet showText', () => {
  it('opens a modal sheet with the title as its heading and the text as readable text, line breaks kept', () => {
    const { el } = textSheet();
    const dialog = q(el, 'dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-labelledby')).toBe(q(el, 'h2')?.id);
    expect(q(el, 'h2')?.textContent).toBe('Note title');
    expect(q(el, '.text')?.textContent).toBe(text);
    expect(el.open).toBe(true);
  });

  it('puts one control per action in the foot, in order: buttons for ids, a real link for an href', () => {
    const { el } = textSheet();
    const foot = qa(el, '.foot > *');
    expect(foot.map((n) => n.tagName.toLowerCase())).toEqual(['oss-button', 'a', 'oss-button']);
    expect(foot.map((n) => n.textContent?.trim())).toEqual(['Copy', 'Email', 'Add to calendar']);
    expect(foot[0]?.getAttribute('variant')).toBe('primary');
    expect(foot[2]?.getAttribute('variant')).toBe('ghost');
    expect(foot[2]?.getAttribute('icon')).toBe('calendar');
    expect(foot[1]?.getAttribute('href')).toBe('mailto:?subject=A%20b&body=C%0AD');
    expect(qa(el, '.foot oss-button[variant="primary"]')).toHaveLength(1);
  });

  it('emits oss-sheet-action with the id and stays open', () => {
    const { el } = textSheet();
    const seen: unknown[] = [];
    el.addEventListener('oss-sheet-action', (e) => seen.push((e as CustomEvent).detail));
    (qa(el, '.foot oss-button')[0] as HTMLElement).click();
    (qa(el, '.foot oss-button')[1] as HTMLElement).click();
    expect(seen).toEqual([{ id: 'copy' }, { id: 'cal' }]);
    expect((q(el, 'dialog') as HTMLDialogElement).open).toBe(true);
  });

  it('shows a message in a status line with say()', () => {
    const { el } = textSheet();
    const status = q(el, '.status');
    expect(status?.getAttribute('role')).toBe('status');
    expect(status?.textContent).toBe('');
    el.say('Copied');
    expect(status?.textContent).toBe('Copied');
  });

  it('selects the whole text with selectText()', () => {
    const { el } = textSheet();
    el.selectText();
    const selection = (el.shadowRoot as unknown as { getSelection?: () => Selection | null }).getSelection?.() ?? document.getSelection();
    expect(selection?.toString()).toBe(text);
  });

  it('does nothing in say() and selectText() when no text sheet is open', () => {
    const el = document.createElement('oss-sheet') as OssSheet;
    document.body.append(el);
    expect(() => {
      el.say('Copied');
      el.selectText();
    }).not.toThrow();
  });

  it('moves focus into the sheet, onto the first action', () => {
    const { el } = textSheet();
    expect(deepActiveElement()).toBe(qa(el, '.foot oss-button')[0]?.shadowRoot?.querySelector('button'));
  });
});

describe('oss-sheet showText closing', () => {
  it('keeps Tab inside the sheet: Tab from the last control wraps to the first, Shift+Tab from the first to the last', () => {
    const { el } = textSheet();
    const dialog = q(el, 'dialog') as HTMLDialogElement;
    const stops = tabbables(dialog);
    // Close, then the three actions; the text itself is not a tab stop.
    expect(stops).toHaveLength(4);
    (stops[stops.length - 1] as HTMLElement).focus();
    key(stops[stops.length - 1] as Element, 'Tab');
    expect(deepActiveElement()).toBe(stops[0]);
    const back = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, composed: true, cancelable: true });
    (stops[0] as HTMLElement).dispatchEvent(back);
    expect(deepActiveElement()).toBe(stops[stops.length - 1]);
  });

  it('closes on Escape, emits oss-cancel once and returns focus to the opener', () => {
    const { el, opener } = textSheet();
    const cancel = vi.fn();
    el.addEventListener('oss-cancel', cancel);
    key(q(el, 'dialog') as Element, 'Escape');
    expect(cancel).toHaveBeenCalledTimes(1);
    expect((q(el, 'dialog') as HTMLDialogElement).open).toBe(false);
    expect(el.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('closes with the Close button, emits oss-cancel once and returns focus to the opener', () => {
    const { el, opener } = textSheet();
    const cancel = vi.fn();
    el.addEventListener('oss-cancel', cancel);
    const close = q(el, '.head oss-button') as HTMLElement;
    expect(close.getAttribute('label')).toBe('Close');
    close.click();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect((q(el, 'dialog') as HTMLDialogElement).open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
});
