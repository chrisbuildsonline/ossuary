/// <reference path="../../../../packages/ossuary-core/node_modules/vite/client.d.ts" />
// The source text of packages/ossuary-core, bundled into the summon page by Vite as plain strings. It feeds one check, the
// core boundary rules. Nothing here is run, fetched or sent anywhere. The browser cannot read the disk, so the build does.
const raw = import.meta.glob<string>(
  ['../../../../packages/ossuary-core/**/*.{ts,css,json,md}', '!../../../../packages/ossuary-core/**/node_modules/**'],
  { query: '?raw', import: 'default', eager: true },
);

/** Core file path, relative to the core folder and written with `/`, to its source text. */
export const coreSources: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(raw).map(([path, text]) => [path.replace(/^.*?packages\/ossuary-core\//, ''), text]),
);
