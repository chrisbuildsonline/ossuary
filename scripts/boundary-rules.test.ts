import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkBoundaryFiles } from './boundary-rules';
import { checkBoundary } from './check-boundary';
import { domainWords } from './domain-words';

const core = fileURLToPath(new URL('../packages/ossuary-core', import.meta.url));

describe('checkBoundaryFiles (the boundary rules over a map of path to text)', () => {
  it('passes clean files', () => {
    expect(checkBoundaryFiles({ 'src/engine/a.ts': "import { z } from 'zod';\nexport const a = 1;\n", 'README.md': 'All lifespans.' }, ['kettle'])).toEqual([]);
  });

  it('flags an app import, Date and a DOM name in a pure layer, and a domain word in any file', () => {
    expect(
      checkBoundaryFiles(
        {
          'src/ui/a.ts': "import { x } from '../../../../apps/some-app/src/x';\n",
          'src/engine/b.ts': 'export const t = () => new Date();\n',
          'src/schema/c.ts': 'export const d = document.title;\n',
          'gallery/d.json': '{ "name": "Kettle" }',
        },
        ['kettle'],
      ),
    ).toEqual([
      'gallery/d.json: mentions "kettle" (core has no domain words)',
      "src/engine/b.ts: uses Date (time must come in as an argument)",
      'src/schema/c.ts: uses document (engine, schema and ics stay DOM-free)',
      "src/ui/a.ts: imports '../../../../apps/some-app/src/x' (core must not depend on an app or tool)",
    ]);
  });

  it('lets a comment or a test in a pure layer say Date', () => {
    expect(checkBoundaryFiles({ 'src/engine/a.ts': '// no Date here\nexport const a = 1;\n', 'src/engine/a.test.ts': 'new Date();\n' }, [])).toEqual([]);
  });

  it('flags a domain word even inside a comment', () => {
    expect(checkBoundaryFiles({ 'src/ui/a.ts': '// a kettle\nexport const a = 1;\n' }, ['kettle'])).toEqual(['src/ui/a.ts: mentions "kettle" (core has no domain words)']);
  });

  it('gives the same answer as the hook on the real core', () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => (name === 'node_modules' ? [] : statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
    const files = Object.fromEntries(walk(core).map((f) => [relative(core, f).split(sep).join('/'), readFileSync(f, 'utf8')]));
    expect(Object.keys(files).length).toBeGreaterThan(150);
    expect(checkBoundaryFiles(files, domainWords)).toEqual(checkBoundary(core));
    expect(checkBoundaryFiles(files, domainWords)).toEqual([]);
  });
});
