// @vitest-environment happy-dom
// The probe that says when the app in the frame has drawn its samples, so the finale can grow the real app (task 46).
import { beforeEach, describe, expect, it } from 'vitest';
import { appDrawn, waitForApp } from './app-ready';

/** An `oss-item` whose shadow root holds an `oss-decay`, which has drawn an svg in its own shadow root when `drawn` is true. */
function item(doc: Document, drawn: boolean, nested = false): HTMLElement {
  const el = doc.createElement('oss-item');
  const decay = doc.createElement('oss-decay');
  if (drawn) decay.attachShadow({ mode: 'open' }).append(doc.createElement('svg'));
  else decay.attachShadow({ mode: 'open' });
  const card = doc.createElement('div');
  card.append(decay);
  el.attachShadow({ mode: 'open' }).append(nested ? Object.assign(doc.createElement('section'), {}) : card);
  if (nested) el.shadowRoot?.querySelector('section')?.append(card);
  return el;
}

/** A list element whose shadow root holds the items, as oss-list does. */
function list(doc: Document, ...items: HTMLElement[]): HTMLElement {
  const el = doc.createElement('oss-list');
  el.attachShadow({ mode: 'open' }).append(...items);
  return el;
}

beforeEach(() => document.body.replaceChildren());

describe('appDrawn', () => {
  it('is false for an empty document and for a list with no items', () => {
    expect(appDrawn(document)).toBe(false);
    document.body.append(list(document));
    expect(appDrawn(document)).toBe(false);
  });

  it('is false while an item has not drawn its motif', () => {
    document.body.append(list(document, item(document, false)));
    expect(appDrawn(document)).toBe(false);
  });

  it('is false when one of several items has not drawn', () => {
    document.body.append(list(document, item(document, true), item(document, false), item(document, true)));
    expect(appDrawn(document)).toBe(false);
  });

  it('is true when every item has drawn its motif, found through shadow roots at any depth', () => {
    document.body.append(list(document, item(document, true), item(document, true, true)));
    expect(appDrawn(document)).toBe(true);
  });

  it('finds items that sit in the light DOM too', () => {
    document.body.append(item(document, true));
    expect(appDrawn(document)).toBe(true);
  });

  it('is false for an item with no motif at all', () => {
    const bare = document.createElement('oss-item');
    bare.attachShadow({ mode: 'open' });
    document.body.append(bare);
    expect(appDrawn(document)).toBe(false);
  });
});

describe('waitForApp', () => {
  /** A frame whose document starts empty and is given its items after `after` ms of the fake clock. */
  function setup(after: number | undefined) {
    let t = 0;
    const doc = document.implementation.createHTMLDocument('app');
    const sleeps: number[] = [];
    const iframe = { contentDocument: doc } as unknown as HTMLIFrameElement;
    const sleep = async (ms: number): Promise<void> => {
      sleeps.push(ms);
      t += ms;
      if (after !== undefined && t >= after && doc.body.childElementCount === 0) doc.body.append(list(doc, item(doc, true), item(doc, true)));
    };
    return { iframe, sleep, now: () => t, sleeps, doc };
  }

  it('resolves true at once when the app has already drawn', async () => {
    const { iframe, sleep, now, sleeps } = setup(0);
    const doc = iframe.contentDocument as Document;
    doc.body.append(list(doc, item(doc, true)));
    expect(await waitForApp(iframe, { sleep, now })).toBe(true);
    expect(sleeps).toEqual([]);
  });

  it('polls with the interval until the samples are drawn, then resolves true', async () => {
    const { iframe, sleep, now, sleeps } = setup(230);
    expect(await waitForApp(iframe, { sleep, now })).toBe(true);
    expect(sleeps.length).toBeGreaterThan(1);
    for (const ms of sleeps) expect(ms).toBe(50);
    expect(now()).toBeGreaterThanOrEqual(230);
    expect(now()).toBeLessThan(230 + 50);
  });

  it('gives up after the ceiling of 4000 ms and resolves false, so a frame that never draws cannot hold the ritual', async () => {
    const { iframe, sleep, now } = setup(undefined);
    expect(await waitForApp(iframe, { sleep, now })).toBe(false);
    expect(now()).toBeGreaterThanOrEqual(4000);
    expect(now()).toBeLessThanOrEqual(4000 + 50);
  });

  it('uses the interval and the ceiling it is given', async () => {
    const { iframe, sleep, now, sleeps } = setup(undefined);
    expect(await waitForApp(iframe, { sleep, now, interval: 100, ceiling: 1000 })).toBe(false);
    expect(sleeps.every((ms) => ms === 100)).toBe(true);
    expect(now()).toBe(1000);
  });

  it('resolves true when the document cannot be read (another origin) or is not there', async () => {
    const sleep = async (): Promise<void> => {};
    const blocked = {
      get contentDocument(): Document {
        throw new DOMException('Blocked a frame', 'SecurityError');
      },
    } as unknown as HTMLIFrameElement;
    expect(await waitForApp(blocked, { sleep, now: () => 0 })).toBe(true);
    expect(await waitForApp({ contentDocument: null } as unknown as HTMLIFrameElement, { sleep, now: () => 0 })).toBe(true);
  });
});
