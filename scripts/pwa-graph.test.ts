// The browser code of each app registers its worker from the browser-only subpath, so no app bundle pulls in the
// Vite plugin and its node: imports (which Vite would externalize with a warning on every build).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const mains = ['apps/pantry-reaper', 'apps/warranty-wraith', 'apps/library-lich', 'tools/bone-forge/template'].map((d) => `${d}/src/main.ts`);

describe('pwa import graph', () => {
  it.each(mains)('%s imports registerSw from @ossuary/core/pwa/register', (file) => {
    const text = read(file);
    expect(text).toContain("from '@ossuary/core/pwa/register'");
    expect(text).not.toMatch(/from '@ossuary\/core\/pwa'/);
  });

  it('exports the browser-only subpath, which imports no node: module', () => {
    const pkg = JSON.parse(read('packages/ossuary-core/package.json')) as { exports: Record<string, string> };
    expect(pkg.exports['./pwa/register']).toBe('./src/pwa/register.ts');
    expect(read('packages/ossuary-core/src/pwa/register.ts')).not.toMatch(/node:/);
  });
});
