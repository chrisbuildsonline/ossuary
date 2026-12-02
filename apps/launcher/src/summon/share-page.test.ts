// @vitest-environment happy-dom
// Sharing from the summon page (summon-an-app, requirement 35): the "Copy share link" button after a raise, and what a
// shared link does when it is opened. The second part is written to show that a link only fills the form.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type BoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { buildSpec } from './build-spec';
import { deriveLook } from './look';
import { palettes } from './presets';
import { decodeSpec, encodeSpec, readSharePayload } from './share';
import { type SummonPage, type SummonParts, renderSummon, startSummon, takeSharedPayload } from './summon';

let root: HTMLElement;
let page: SummonPage | undefined;

beforeEach(() => {
  root = document.createElement('div');
  document.body.replaceChildren(root);
});
afterEach(() => {
  page?.stop();
  page = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const q = <T extends Element = HTMLElement>(selector: string): T => {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`nothing matches ${selector}`);
  return el;
};
const mount = (deps: Parameters<typeof renderSummon>[1] = {}) => {
  page = renderSummon(root, { effects: false, ...deps });
  return page;
};
const submit = () => q<HTMLFormElement>('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const type = (el: HTMLInputElement, value: string) => {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
};
const later = (ms = 30) => new Promise((done) => setTimeout(done, ms));

/** What the ritual does to the page: it shows "Open in its own tab" when the app runs and hides it when it resets. */
const ritual = () =>
  vi.fn(async (_spec: BoneSpec, parts: SummonParts) => {
    parts.ownTab.setAttribute('href', 'summoned.html?app=passport');
    parts.ownTab.hidden = false;
  });
const shareButton = () => q<HTMLButtonElement>('button.share');
const line = () => q('.share-line');
const here = () => new URL('summon.html', location.href).href;

describe('the "Copy share link" button (35.6)', () => {
  it('is not shown before a raise, and is a quiet button beside "Open in its own tab"', () => {
    mount({ raise: ritual() });
    expect(shareButton().hidden).toBe(true);
    expect(shareButton().textContent).toContain('Copy share link');
    expect(shareButton().classList.contains('ghost')).toBe(true);
    expect(shareButton().classList.contains('pill')).toBe(false);
    expect(shareButton().parentElement).toBe(q('.own-tab').parentElement);
    expect(root.querySelectorAll('button.pill')).toHaveLength(1);
  });

  it('shows after a raise, together with the own-tab link, and hides when the ritual hides that link', async () => {
    const raise = ritual();
    const started = mount({ raise });
    submit();
    await vi.waitFor(() => expect(shareButton().hidden).toBe(false));
    expect(started.parts.ownTab.hidden).toBe(false);
    started.parts.ownTab.hidden = true;
    await vi.waitFor(() => expect(shareButton().hidden).toBe(true));
  });

  it('copies an absolute summon.html#spec= link for the spec that was raised, not for what the form says now', async () => {
    const raise = ritual();
    const writeText = vi.fn(async (_text: string) => undefined);
    mount({ raise, clipboard: { writeText } });
    submit();
    await vi.waitFor(() => expect(shareButton().hidden).toBe(false));
    // The form is editable again after a raise. Edit it: the link must still be for the app in the frame.
    type(q<HTMLInputElement>('input[name="name"]'), 'Something else');
    shareButton().click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const link = writeText.mock.calls[0]?.[0] ?? '';
    expect(link.startsWith(`${here()}#spec=`)).toBe(true);
    const payload = readSharePayload(new URL(link).hash);
    expect(payload).toBeDefined();
    const raised = raise.mock.calls[0]?.[0];
    expect(raised?.name).toBe('Passport');
    expect(await decodeSpec(payload ?? '')).toEqual(raised);
  });

  it('says in words that the link was copied, in a status line that is in the page from the start', async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    mount({ raise: ritual(), clipboard: { writeText } });
    expect(line().getAttribute('role')).toBe('status');
    expect(line().textContent).toBe('');
    submit();
    await vi.waitFor(() => expect(shareButton().hidden).toBe(false));
    shareButton().click();
    await vi.waitFor(() => expect(line().textContent).toMatch(/Link copied/));
    expect(line().textContent).toContain('Anyone who opens it can raise this app on their own device.');
    expect(root.querySelector('.share-field')).toBeNull();
  });

  it('shows the link to copy by hand, in a labelled read-only field, when the clipboard is blocked', async () => {
    const writeText = vi.fn(async (_text: string) => {
      throw new Error('denied');
    });
    mount({ raise: ritual(), clipboard: { writeText } });
    submit();
    await vi.waitFor(() => expect(shareButton().hidden).toBe(false));
    shareButton().click();
    await vi.waitFor(() => expect(root.querySelector('.share-field')).not.toBeNull());
    const field = q<HTMLInputElement>('.share-field');
    expect(line().textContent).toMatch(/blocked/i);
    expect(line().textContent).not.toMatch(/Link copied/);
    expect(field.readOnly).toBe(true);
    expect(field.value.startsWith(`${here()}#spec=`)).toBe(true);
    expect(q<HTMLLabelElement>(`label[for="${field.id}"]`).textContent).toMatch(/link/i);
    expect(field.selectionEnd).toBe(field.value.length);
    expect(field.selectionStart).toBe(0);
  });

  it('does the same when there is no clipboard at all', async () => {
    mount({ raise: ritual(), clipboard: null });
    submit();
    await vi.waitFor(() => expect(shareButton().hidden).toBe(false));
    shareButton().click();
    await vi.waitFor(() => expect(root.querySelector('.share-field')).not.toBeNull());
    expect(line().textContent).toMatch(/blocked|not available/i);
  });

  it('says so when the spec is too large to share, and shows no link', async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    mount({ raise: ritual(), clipboard: { writeText }, encode: async () => undefined });
    submit();
    await vi.waitFor(() => expect(shareButton().hidden).toBe(false));
    shareButton().click();
    await vi.waitFor(() => expect(line().textContent).toMatch(/too large/i));
    expect(writeText).not.toHaveBeenCalled();
    expect(root.querySelector('.share-field')).toBeNull();
  });

  it('clears the old message and the field when the app is raised again, and takes nothing from storage', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const writeText = vi.fn(async (_text: string) => {
      throw new Error('denied');
    });
    mount({ raise: ritual(), clipboard: { writeText } });
    submit();
    await vi.waitFor(() => expect(shareButton().hidden).toBe(false));
    shareButton().click();
    await vi.waitFor(() => expect(root.querySelector('.share-field')).not.toBeNull());
    submit();
    await later();
    expect(root.querySelector('.share-field')).toBeNull();
    expect(line().textContent).toBe('');
    expect(setItem).not.toHaveBeenCalled();
  });
});

// ---- opening a shared link (35.7 to 35.10) ---------------------------------------------------------------------------------

const all = <T extends Element = HTMLElement>(selector: string): T[] => [...root.querySelectorAll<T>(selector)];
const nameInput = () => q<HTMLInputElement>('input[name="name"]');
const checked = (name: string) => all<HTMLInputElement>(`input[name="${name}"]`).find((r) => r.checked)?.value;
const jsonSpec = () => JSON.parse(q('pre.json').textContent ?? '') as BoneSpec;
const rowValues = () =>
  all('.lifespan').map((row) => ({
    label: row.querySelector<HTMLInputElement>('[name="label"]')?.value,
    amount: Number(row.querySelector<HTMLInputElement>('[name="amount"]')?.value),
    unit: row.querySelector<HTMLSelectElement>('[name="unit"]')?.value,
  }));

/** A spec the form can make, and the payload a share link would carry for it. */
const shared = async (name = 'Dog vaccine') => {
  const input = {
    name,
    lifespans: [
      { label: 'Booster', amount: 3, unit: 'year' as const },
      { label: 'Check', amount: 6, unit: 'month' as const },
      { label: 'Tablet', amount: 30, unit: 'day' as const },
    ],
    motif: 'ghost' as const,
    palette: 'slate' as const,
  };
  const spec = buildSpec(input).spec as BoneSpec;
  return { input, spec, payload: (await encodeSpec(spec)) as string };
};
const noteOf = () => q('.shared-note');

describe('reading the address (35.10)', () => {
  const win = (hash: string, search = '') => {
    const replaceState = vi.fn();
    const location = { hash, search, pathname: '/ossuary/summon.html' };
    return { replaceState, window: { location, history: { replaceState } } as unknown as Pick<Window, 'location' | 'history'> };
  };

  it('returns the payload of #spec=... and removes the hash, keeping the path and the query', () => {
    const { window, replaceState } = win('#spec=z.AbC_-9', '?x=1');
    expect(takeSharedPayload(window)).toBe('z.AbC_-9');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/ossuary/summon.html?x=1');
  });

  it('removes a #spec= hash that cannot be a payload too, and returns nothing', () => {
    const { window, replaceState } = win('#spec=@@ no');
    expect(takeSharedPayload(window)).toBeUndefined();
    expect(replaceState).toHaveBeenCalledWith(null, '', '/ossuary/summon.html');
  });

  it('leaves any other hash alone', () => {
    const { window, replaceState } = win('#details');
    expect(takeSharedPayload(window)).toBeUndefined();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('still returns the payload when the address cannot be rewritten', () => {
    const { window, replaceState } = win('#spec=p.abc');
    replaceState.mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(takeSharedPayload(window)).toBe('p.abc');
  });
});

describe('a shared link fills the form (35.7, 35.9)', () => {
  it('fills the name, the lifespans, the motif and the palette, and shows the same spec in the JSON', async () => {
    const { input, spec, payload } = await shared();
    mount({ shared: payload });
    await vi.waitFor(() => expect(nameInput().value).toBe(input.name));
    expect(rowValues()).toEqual(input.lifespans);
    expect(checked('motif')).toBe('ghost');
    expect(checked('palette')).toBe('slate');
    expect(jsonSpec()).toEqual(spec);
    for (const chip of all('button.chip')) expect(chip.getAttribute('aria-pressed')).toBe('false');
  });

  it('says who it is from and what to press, as a status line above the form', async () => {
    const { payload } = await shared();
    mount({ shared: payload });
    await vi.waitFor(() => expect(root.querySelector('.shared-note')).not.toBeNull());
    expect(noteOf().textContent).toContain('Shared with you: Dog vaccine. Press Raise it to make it on this device.');
    expect(noteOf().getAttribute('role')).toBe('status');
    expect(noteOf().compareDocumentPosition(q('form')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(noteOf().querySelector('a')).toBeNull();
  });

  it('sets a name with markup characters as text only', async () => {
    const { payload } = await shared('<b>Bold</b> & co');
    mount({ shared: payload });
    await vi.waitFor(() => expect(root.querySelector('.shared-note')).not.toBeNull());
    expect(nameInput().value).toBe('<b>Bold</b> & co');
    expect(noteOf().textContent).toContain('Shared with you: <b>Bold</b> & co.');
    expect(root.querySelector('.shared-note b')).toBeNull();
    expect(root.querySelector('b')).toBeNull();
  });

  it('leaves the plain default form and no line for a payload that does not decode', async () => {
    mount({ shared: 'z.not-a-payload' });
    await later(60);
    expect(root.querySelector('.shared-note')).toBeNull();
    expect(nameInput().value).toBe('Passport');
  });

  it('does the same for a valid spec that the form cannot show', async () => {
    const { spec } = await shared();
    const noMotif = { ...spec, theme: { ...spec.theme, motif: undefined } } as BoneSpec;
    const payload = (await encodeSpec(noMotif)) as string;
    expect(await decodeSpec(payload)).toBeDefined();
    mount({ shared: payload });
    await later(60);
    expect(root.querySelector('.shared-note')).toBeNull();
    expect(nameInput().value).toBe('Passport');
  });

  it('offers "Open it" when an app is already saved under that id, and still only says what to press', async () => {
    const { payload } = await shared();
    mount({ shared: payload, isSaved: (id) => id === 'dog-vaccine' });
    await vi.waitFor(() => expect(root.querySelector('.shared-note')).not.toBeNull());
    const open = q<HTMLAnchorElement>('.shared-note a.open-saved');
    expect(open.textContent).toContain('Open it');
    expect(open.getAttribute('href')).toBe('summoned.html?app=dog-vaccine');
    expect(noteOf().textContent).toContain('already raised on this device');
    expect(q<HTMLButtonElement>('button.pill').disabled).toBe(false);
  });

  it('keeps the shared motif, palette and first length while the visitor edits the name', async () => {
    const { payload } = await shared();
    mount({ shared: payload });
    await vi.waitFor(() => expect(root.querySelector('.shared-note')).not.toBeNull());
    const derived = deriveLook('Fire extinguisher');
    expect(derived.motif !== 'ghost' || derived.palette !== 'slate').toBe(true);
    type(nameInput(), 'Fire extinguisher');
    expect(checked('motif')).toBe('ghost');
    expect(checked('palette')).toBe('slate');
    expect(rowValues()[0]).toEqual({ label: 'Booster', amount: 3, unit: 'year' });
    expect(palettes.some((p) => p.id === checked('palette'))).toBe(true);
  });
});

// ---- a crafted link changes nothing until "Raise it" (35.8, 35.9) -------------------------------------------------------------

describe('a crafted #spec link raises nothing and writes nothing', () => {
  const INTENT = 'ossuary:summon:raise';
  let open: ReturnType<typeof vi.fn>;
  let register: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    open = vi.fn();
    register = vi.fn();
    vi.stubGlobal('indexedDB', { open });
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register } });
  });
  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).serviceWorker;
    history.replaceState(null, '', '/');
    sessionStorage.clear();
    localStorage.clear();
  });

  /** The address of a hand-made link: the shared spec, plus a launcher-style ?name=...&raise=1 for another name. */
  const visit = async (deps: Parameters<typeof startSummon>[1] = {}) => {
    const { spec, payload } = await shared();
    history.replaceState(null, '', `/summon.html?name=Other%20thing&raise=1#spec=${payload}`);
    // A session intent for the other name, as the launcher would leave it: a shared link must not read it.
    sessionStorage.setItem(INTENT, 'Other thing');
    const raise = vi.fn(async (_spec: BoneSpec) => undefined);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem');
    page = startSummon(root, { effects: false, raise, ...deps });
    await vi.waitFor(() => expect(root.querySelector('.shared-note')).not.toBeNull());
    return { spec, raise, setItem, removeItem };
  };
  const untouched = (seen: Awaited<ReturnType<typeof visit>>) => {
    expect(seen.raise).not.toHaveBeenCalled();
    expect(seen.setItem).not.toHaveBeenCalled();
    expect(seen.removeItem).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
    expect(Object.keys(localStorage)).toEqual([]);
  };

  it('has spies that would see a write (so the checks below mean something)', async () => {
    const seen = await visit();
    localStorage.setItem('probe', '1');
    sessionStorage.removeItem('probe');
    expect(seen.setItem).toHaveBeenCalledTimes(1);
    expect(seen.removeItem).toHaveBeenCalledTimes(1);
    const probe = indexedDB.open('probe');
    expect(probe).toBeUndefined();
    expect(open).toHaveBeenCalledTimes(1);
    await navigator.serviceWorker.register('probe.js');
    expect(register).toHaveBeenCalledTimes(1);
  });

  it('fills the form from the link, ignores ?name= and ?raise=1 next to it, and removes the hash', async () => {
    const seen = await visit();
    expect(nameInput().value).toBe('Dog vaccine');
    expect(jsonSpec()).toEqual(seen.spec);
    expect(location.hash).toBe('');
    // The launcher's session intent was neither read nor cleared: the shared link has nothing to do with it.
    expect(sessionStorage.getItem(INTENT)).toBe('Other thing');
  });

  it('starts no ritual and writes no storage, however long it waits', async () => {
    const seen = await visit();
    await later(150);
    untouched(seen);
    expect(q<HTMLButtonElement>('button.pill').disabled).toBe(false);
    expect(root.querySelector('.frame')?.getAttribute('data-state')).toBe('idle');
  });

  it('does not replace an app that is already saved: it offers "Open it" and waits for the click', async () => {
    const seen = await visit({ isSaved: (id) => id === 'dog-vaccine' });
    await later(150);
    expect(q<HTMLAnchorElement>('.shared-note a.open-saved').getAttribute('href')).toBe('summoned.html?app=dog-vaccine');
    untouched(seen);
  });

  it('raises exactly once, with the shared spec, when the visitor presses "Raise it"', async () => {
    const seen = await visit();
    submit();
    await vi.waitFor(() => expect(seen.raise).toHaveBeenCalledTimes(1));
    expect(seen.raise.mock.calls[0]?.[0]).toEqual(seen.spec);
    await later(100);
    expect(seen.raise).toHaveBeenCalledTimes(1);
  });

  it('raises what the form builds, so a spec with a rule or a colour the form cannot make never reaches the ritual', async () => {
    const { spec } = await shared();
    const first = spec.lifespans[0] as BoneSpec['lifespans'][number];
    const crafted = {
      ...spec,
      lifespans: [{ ...first, rules: [{ id: 'x', kind: 'extend', by: { amount: 9000, unit: 'year' } }] }, ...spec.lifespans.slice(1)],
    } as unknown as BoneSpec;
    const payload = (await encodeSpec(crafted)) as string;
    history.replaceState(null, '', `/summon.html#spec=${payload}`);
    const raise = vi.fn(async (_spec: BoneSpec) => undefined);
    page = startSummon(root, { effects: false, raise });
    await vi.waitFor(() => expect(root.querySelector('.shared-note')).not.toBeNull());
    submit();
    await vi.waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
    const built = raise.mock.calls[0]?.[0];
    expect(built).toEqual(spec);
    expect(JSON.stringify(built)).not.toContain('9000');
  });

  it('shows the plain form for a link that does not decode, and still removes the hash and writes nothing', async () => {
    history.replaceState(null, '', '/summon.html#spec=z.garbage');
    const raise = vi.fn(async (_spec: BoneSpec) => undefined);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    page = startSummon(root, { effects: false, raise });
    await later(100);
    expect(root.querySelector('.shared-note')).toBeNull();
    expect(nameInput().value).toBe('Passport');
    expect(location.hash).toBe('');
    expect(raise).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });
});
