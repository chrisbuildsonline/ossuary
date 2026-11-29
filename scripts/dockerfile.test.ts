// Docker is not run in the test suite, so this checks the Dockerfile against the repo it builds:
// every `bun run` script exists, the Playwright image matches the installed Playwright, and the
// .dockerignore keeps local installs and builds out while keeping what the tests read.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;

describe('Dockerfile', () => {
  const docker = existsSync(join(root, 'Dockerfile')) ? read('Dockerfile') : '';
  // Instructions only, so comments may mention commands freely.
  const body = docker
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n');

  it('exists', () => {
    expect(docker).not.toBe('');
  });

  it('runs only scripts that package.json has', () => {
    const used = [...body.matchAll(/\bbun run ([\w:-]+)/g)].map((m) => m[1] ?? '');
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((name) => !(name in scripts))).toEqual([]);
  });

  /** Each stage's text, keyed by its name (`FROM ... AS name`); the unnamed ones get their index. */
  const stages = body
    .split(/^(?=FROM )/m)
    .filter((s) => s.startsWith('FROM '))
    .map((text, i) => ({ name: /^FROM \S+ AS (\S+)/i.exec(text)?.[1] ?? String(i), text }));
  const test = stages.find((s) => s.name === 'test')?.text ?? '';
  const last = stages.at(-1);

  it('runs the whole gate in the test target: test, typecheck, both hooks and e2e', () => {
    const cmd = /^CMD .*$/m.exec(test)?.[0] ?? '';
    for (const name of ['test', 'typecheck', 'hook:boundary', 'hook:spec', 'e2e']) expect(cmd).toMatch(new RegExp(`\\bbun run ${name}\\b`));
  });

  it('builds dist and serves it from the last stage, the default target, on 0.0.0.0:$PORT', () => {
    expect(last?.name).not.toBe('test');
    expect(body).toMatch(/^RUN bun run build$/m);
    expect(last?.text).toMatch(/^ENV PORT=4180$/m);
    expect(last?.text).toMatch(/^EXPOSE 4180$/m);
    expect(last?.text).toMatch(/^CMD \["bun", "run", "preview"\]$/m);
    // The server reads PORT and binds every interface (scripts/preview-dist.test.ts checks both).
    expect(read('scripts/preview-dist.ts')).toMatch(/portFrom\(process\.env\)/);
  });

  it('installs with the frozen lockfile and the pinned pnpm', () => {
    const pinned = /^pnpm@(\d+\.\d+\.\d+)$/.exec((JSON.parse(read('package.json')) as { packageManager: string }).packageManager)?.[1];
    expect(body).toContain(`pnpm@${pinned} install --frozen-lockfile`);
  });

  it('uses the Playwright image of the installed Playwright version', () => {
    const installed = (JSON.parse(read('node_modules/@playwright/test/package.json')) as { version: string }).version;
    expect(body).toMatch(new RegExp(`^FROM mcr\\.microsoft\\.com/playwright:v${installed.replaceAll('.', '\\.')}-\\w+`, 'm'));
  });
});

describe('.dockerignore', () => {
  const lines = existsSync(join(root, '.dockerignore'))
    ? read('.dockerignore')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'))
    : [];

  it('keeps local installs, builds and secrets out', () => {
    for (const entry of ['**/node_modules', '**/dist', '.env', '.git']) expect(lines).toContain(entry);
  });

  it('keeps the files the tests read', () => {
    for (const kept of ['.kiro', 'design', 'scripts', 'pnpm-lock.yaml', 'apps', 'packages', 'tools']) {
      expect(lines.filter((l) => l === kept || l === `${kept}/` || l === `/${kept}`)).toEqual([]);
    }
  });
});
