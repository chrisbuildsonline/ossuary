// The core boundary rules over a map of path to source text, with no file system, clock or DOM, so the same rules
// run in hook:boundary (scripts/check-boundary.ts reads the disk) and in the browser (the launcher's summon page).
// Core never depends on an app or tool, the pure layers (engine, schema, ics) never read the clock or touch the DOM,
// and core holds no domain words.

const pure = ['engine', 'schema', 'ics'].map((layer) => `src/${layer}/`);
const domGlobals = /\b(document|window|navigator|customElements|HTMLElement|localStorage|indexedDB)\b/;
const specifier = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;

const appOrTool = (spec: string) => /(^|\/)(apps|tools)\//.test(spec) || (spec.startsWith('@ossuary/') && !spec.startsWith('@ossuary/core'));
const domModule = (spec: string) => /(^|\/)(ui|store|pwa)(\/|$)/.test(spec) || spec === 'idb' || spec.endsWith('-dom');

/** Source without comments, so a comment may say "no Date object". */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

/** Every boundary problem in `files` (path relative to the core folder, with `/`), sorted. Empty means it holds. */
export function checkBoundaryFiles(files: Readonly<Record<string, string>>, words: readonly string[]): string[] {
  const problems: string[] = [];
  for (const [path, text] of Object.entries(files)) {
    const lower = text.toLowerCase();
    for (const word of words) if (lower.includes(word)) problems.push(`${path}: mentions "${word}" (core has no domain words)`);
    if (!path.endsWith('.ts')) continue;

    const imports = [...text.matchAll(specifier)].map((m) => m[1] ?? '');
    for (const spec of imports.filter(appOrTool)) problems.push(`${path}: imports '${spec}' (core must not depend on an app or tool)`);

    if (!pure.some((dir) => path.startsWith(dir)) || path.endsWith('.test.ts')) continue;
    const body = code(text);
    if (/\bDate\b/.test(body)) problems.push(`${path}: uses Date (time must come in as an argument)`);
    for (const spec of imports.filter(domModule)) problems.push(`${path}: imports '${spec}' (engine, schema and ics stay DOM-free)`);
    const dom = domGlobals.exec(body);
    if (dom) problems.push(`${path}: uses ${dom[1]} (engine, schema and ics stay DOM-free)`);
  }
  return problems.sort();
}
