/// <reference path="../../../../packages/ossuary-core/node_modules/vite/client.d.ts" />
// The entry of summoned.html: reads ?app=<id>, loads the spec saved for it and mounts the bone-forge template app with
// that spec. No spec, or one that does not validate, shows an error note with a way back and mounts nothing.
// This module runs nothing on import; summoned.html calls startSummoned.
import { ensureDocumentTokens } from '../../../../packages/ossuary-core/src/ui/styles.ts';
import '../../../../packages/ossuary-core/src/ui/elements/oss-note.ts';
import { type App, type AppDeps, mountApp } from '../../../../tools/bone-forge/template/src/app';
import { type SpecStorage, loadSpec } from './saved';
import { buildSamples } from './samples';

export interface SummonedDeps {
  /** The page's query string. Defaults to the location's. */
  search?: string;
  /** Where saved specs live. Defaults to localStorage; `null` means none. */
  storage?: SpecStorage | null;
  mount?: (root: HTMLElement, deps: AppDeps) => Promise<App>;
  clock?: () => Date;
  newId?: () => string;
  indexedDB?: IDBFactory;
}

/** The app id in a query string such as `?app=passport`, or nothing. */
export function appIdFrom(search: string): string | undefined {
  return new URLSearchParams(search).get('app') || undefined;
}

const css = `
body { margin: 0; background: var(--canvas); }
.summoned-missing { display: grid; justify-items: start; gap: var(--s-4); max-width: 720px; margin: var(--s-14) auto; padding: 0 var(--s-4); }
.summoned-missing a {
  display: inline-flex; align-items: center; min-height: 44px; color: var(--accent-ink); font: var(--t-label); text-decoration: underline;
}
`;

const pageCss = new CSSStyleSheet();
pageCss.replaceSync(css);

function showMissing(root: HTMLElement): void {
  const note = document.createElement('oss-note');
  note.setAttribute('tone', 'error');
  note.setAttribute('text', 'This app could not be found on this device');
  const back = document.createElement('a');
  back.href = 'summon.html';
  back.textContent = 'Raise an app';
  const box = document.createElement('div');
  box.className = 'summoned-missing';
  box.append(note, back);
  root.replaceChildren(box);
}

/** Mounts the app named by ?app=, and returns it; returns nothing when there is no valid spec for that id. */
export async function startSummoned(root: HTMLElement, deps: SummonedDeps = {}): Promise<App | undefined> {
  ensureDocumentTokens(document);
  if (!document.adoptedStyleSheets.some((s) => s === pageCss)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, pageCss];
  const id = appIdFrom(deps.search ?? location.search);
  const spec = id === undefined ? undefined : deps.storage === undefined ? loadSpec(id) : loadSpec(id, deps.storage);
  if (!spec) {
    showMissing(root);
    return undefined;
  }
  document.title = spec.name;
  return (deps.mount ?? mountApp)(root, {
    spec,
    clock: deps.clock ?? (() => new Date()),
    newId: deps.newId ?? (() => crypto.randomUUID()),
    indexedDB: deps.indexedDB,
    // The first visit shows one item that is fine, one that is ending and one that is dead, so the decay is seen at once.
    samples: (today) => buildSamples(spec, today),
  });
}
