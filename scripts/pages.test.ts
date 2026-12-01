// GitHub Pages serves the repo at a sub-path (/ossuary/), so the workflow must publish the one relative-base build.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const workflow = readFileSync(join(root, '.github/workflows/pages.yml'), 'utf8');

describe('pages workflow', () => {
  it('installs from the lockfile, runs bun run build and publishes dist/', () => {
    expect(workflow).toContain('pnpm@10.34.9 install --frozen-lockfile');
    expect(workflow).toContain('run: bun run build');
    expect(workflow).toMatch(/upload-pages-artifact@v\d[\s\S]*path: dist\b/);
    expect(workflow).toContain('actions/deploy-pages@v');
  });

  it('builds every page with a relative base, so it works from /ossuary/', () => {
    expect(readFileSync(join(root, 'scripts/build-dist.ts'), 'utf8')).toContain("'--base', './'");
  });
});
