// The kiro-cli runner trusts read-only tools by default and refuses write or shell tools without --allow-write.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (...args: string[]) => spawnSync('bun', ['scripts/kiro-run.ts', ...args], { cwd: root, encoding: 'utf8' });

describe('kiro-run', () => {
  it.each(['fs_read,fs_write', 'fs_read,execute_bash', 'shell', 'write'])('refuses to trust %s without --allow-write', (tools) => {
    const r = run('test-refusal', 'no-such-prompt.txt', tools);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('--allow-write');
  });

  it('needs a name and a prompt file', () => {
    expect(run().status).toBe(2);
  });
});
