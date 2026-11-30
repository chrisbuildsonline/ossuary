// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Store } from '../../store/repo';
import { now, widget } from '../../testing/ui-fixtures';
import { deepActiveElement } from '../a11y/focus-trap';
import type { OssField } from './oss-field';
import './oss-import';
import type { OssImport } from './oss-import';

afterEach(() => document.body.replaceChildren());

const q = (el: Element, sel: string) => el.shadowRoot?.querySelector(sel) ?? null;
const qa = (el: Element, sel: string) => Array.from(el.shadowRoot?.querySelectorAll(sel) ?? []);

const csv = 'name,kept in,made\nBlue widget,cold,2026-11-04\nRed widget,Cold,2026-11-01\nNo date widget,cold,\n';

function setup() {
  const store = {
    createMany: vi.fn(async (values: unknown[]) => ({ ok: true, value: { added: values.length, updated: 0, removed: 0 } })),
    importBackup: vi.fn(async () => ({ ok: true, value: { added: 1, updated: 0, removed: 0 } })),
    list: vi.fn(async () => ({ ok: true, value: [] })),
  } as unknown as Store;
  const el = document.createElement('oss-import') as OssImport;
  Object.assign(el, { spec: widget, now, store });
  const opener = document.createElement('button');
  document.body.append(opener, el);
  opener.focus();
  el.show();
  return { el, store, opener };
}

const paste = (el: OssImport, text: string) => {
  const area = q(el, 'textarea') as HTMLTextAreaElement;
  area.value = text;
  area.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('oss-import', () => {
  it('offers paste, upload and restore as a segmented source, in a modal with a step caption', () => {
    const { el } = setup();
    expect((q(el, 'dialog') as HTMLDialogElement).open).toBe(true);
    const source = q(el, 'oss-field') as OssField;
    expect(source.field?.kind === 'enum' && source.field.options.map((o) => o.label)).toEqual(['Paste CSV', 'Upload file', 'Restore backup']);
    expect(q(el, '.steps')?.textContent).toBe('1 of 3');
    expect(q(el, 'textarea')).toBeTruthy();
  });

  it('maps columns, previews rows with countdowns and skipped reasons, then imports on confirm', async () => {
    const { el, store, opener } = setup();
    paste(el, csv);
    const selects = qa(el, '.map select') as HTMLSelectElement[];
    expect(selects.map((s) => s.value)).toEqual(['name', 'place', 'made']);
    expect(qa(el, '.preview oss-item')).toHaveLength(2);
    const skipped = qa(el, '.preview .skipped');
    expect(skipped).toHaveLength(1);
    expect(skipped[0]?.querySelector('oss-pill')?.getAttribute('tone')).toBe('urgent');
    expect(skipped[0]?.querySelector('oss-pill')?.getAttribute('label')).toBeTruthy();
    expect(q(el, '.summary')?.textContent).toBe('2 items ready, 1 skipped');
    const primary = q(el, '.foot oss-button[variant="primary"]') as HTMLElement;
    expect(primary.textContent).toBe('Import 2 items');
    expect(store.createMany).not.toHaveBeenCalled();
    const done = new Promise((resolve) => el.addEventListener('oss-imported', (e) => resolve((e as CustomEvent).detail)));
    primary.click();
    expect(await done).toEqual({ added: 2, updated: 0, removed: 0 });
    expect(store.createMany).toHaveBeenCalledTimes(1);
    expect((q(el, 'dialog') as HTMLDialogElement).open).toBe(false);
    expect(deepActiveElement()).toBe(opener);
  });

  it('re-previews when a mapping changes to ignore', () => {
    const { el } = setup();
    paste(el, csv);
    const made = (qa(el, '.map select') as HTMLSelectElement[])[2] as HTMLSelectElement;
    made.value = '';
    made.dispatchEvent(new Event('change', { bubbles: true }));
    expect(q(el, '.summary')?.textContent).toBe('0 items ready, 3 skipped');
    expect((q(el, '.foot oss-button[variant="primary"]') as HTMLElement).hasAttribute('disabled')).toBe(true);
  });

  it('restores a backup in merge mode', async () => {
    const { el, store } = setup();
    const source = q(el, 'oss-field') as OssField;
    source.dispatchEvent(new CustomEvent('oss-change', { detail: { key: 'source', value: 'backup' }, bubbles: true, composed: true }));
    const backup = JSON.stringify({
      format: 'ossuary-backup',
      version: 1,
      appId: 'widget-tracker',
      exportedAt: '2026-11-14T10:00:00.000Z',
      items: [{ id: 'a', values: { name: 'Blue widget', place: 'cold', made: '2026-11-04' }, createdAt: 'x', updatedAt: 'x' }],
    });
    paste(el, backup);
    await vi.waitFor(() => expect(q(el, '.summary')?.textContent).toBe('1 item in this backup: 1 new, 0 updated'));
    const primary = q(el, '.foot oss-button[variant="primary"]') as HTMLElement;
    expect(primary.textContent).toBe('Restore 1 item');
    primary.click();
    await vi.waitFor(() => expect(store.importBackup).toHaveBeenCalledWith(backup, 'merge'));
  });

  const pick = (el: OssImport, source: string) =>
    (q(el, 'oss-field') as OssField).dispatchEvent(new CustomEvent('oss-change', { detail: { key: 'source', value: source }, bubbles: true, composed: true }));
  const upload = (el: OssImport, name: string, text: string) => {
    const input = q(el, 'input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File([text], name)], configurable: true });
    input.dispatchEvent(new Event('change'));
  };
  /** The inline alert: outside every step, so no step on a phone hides it. */
  const alertNote = (el: OssImport) => {
    const note = q(el, '.scroll > oss-note[tone="error"]');
    return note?.shadowRoot?.querySelector('[role="alert"]') ? note : null;
  };

  it('shows a file it cannot read as an inline alert on every step, and Try again opens the file picker', async () => {
    const { el } = setup();
    pick(el, 'upload');
    upload(el, 'backup.json', '{ not a backup');
    await vi.waitFor(() => expect(alertNote(el)).not.toBeNull());
    const note = alertNote(el) as HTMLElement;
    expect(note.getAttribute('text')).toBeTruthy();
    expect(note.getAttribute('action')).toBe('Try again');
    expect(note.closest('section')).toBeNull();
    expect(q(el, '.summary')).toBeNull();
    expect((q(el, '.foot oss-button[variant="primary"]') as HTMLElement).hasAttribute('disabled')).toBe(true);

    const picker = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    note.dispatchEvent(new CustomEvent('oss-action'));
    expect(alertNote(el)).toBeNull();
    expect(q(el, '.drop')).not.toBeNull();
    expect(picker).toHaveBeenCalledTimes(1);
    expect(picker.mock.instances[0]).toBe(q(el, 'input[type="file"]'));
    picker.mockRestore();
  });

  it('names an empty file instead of showing nothing', async () => {
    const { el } = setup();
    pick(el, 'upload');
    upload(el, 'list.csv', '  \n');
    await vi.waitFor(() => expect(alertNote(el)?.getAttribute('text')).toBe('This file is empty.'));
  });

  it('shows pasted text it cannot read as an inline alert, and Try again clears the text', () => {
    const { el } = setup();
    pick(el, 'backup');
    paste(el, '{ not a backup');
    const note = alertNote(el) as HTMLElement;
    expect(note).not.toBeNull();
    note.dispatchEvent(new CustomEvent('oss-action'));
    expect(alertNote(el)).toBeNull();
    expect((q(el, 'textarea') as HTMLTextAreaElement).value).toBe('');
    expect(deepActiveElement()).toBe(q(el, 'textarea'));
  });

  it('shows a failed import as an inline alert', async () => {
    const { el, store } = setup();
    vi.mocked(store.createMany).mockResolvedValueOnce({ ok: false, error: { code: 'unavailable', message: 'Storage is full.' } } as never);
    paste(el, csv);
    (q(el, '.foot oss-button[variant="primary"]') as HTMLElement).click();
    await vi.waitFor(() => expect(alertNote(el)?.getAttribute('text')).toBe('Storage is full.'));
    expect((q(el, 'dialog') as HTMLDialogElement).open).toBe(true);
  });

  it('closes on Escape', () => {
    const { el } = setup();
    q(el, 'dialog')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect((q(el, 'dialog') as HTMLDialogElement).open).toBe(false);
  });

  it('shows a skipped reason as wrapping text beside a short Skipped pill', () => {
    const { el } = setup();
    paste(el, csv);
    const skipped = qa(el, '.preview .skipped')[0];
    expect(skipped?.querySelector('oss-pill')?.getAttribute('label')).toBe('Skipped');
    expect(skipped?.querySelector('.reason')?.textContent).toBe('No date for Made');
  });

  it('lets the app resolve rows and pick the spec each preview row is counted with', () => {
    const { el } = setup();
    const longer = structuredClone(widget);
    const main = longer.lifespans[0];
    if (main) main.rules = [];
    Object.assign(main?.base ?? {}, { amount: 40 });
    Object.assign(el, {
      resolve: (values: Record<string, unknown>) => ({ ok: true, values: { ...values, place: 'cold' } }),
      specFor: () => longer,
    });
    paste(el, 'item,date\nBlue widget,2026-11-04\n');
    expect((qa(el, '.map select') as HTMLSelectElement[]).map((s) => s.value)).toEqual(['name', 'made']);
    expect(q(el, '.summary')?.textContent).toBe('1 item ready, 0 skipped');
    const item = q(el, '.preview oss-item') as HTMLElement & { evaluation?: { lifespans: { expiresAt: string }[] } };
    expect(item.evaluation?.lifespans[0]?.expiresAt).toBe('2026-12-14');
  });
});
