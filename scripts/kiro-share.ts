// `bun scripts/kiro-share.ts`: Kiro's share of the repo by git blame at HEAD. A line counts as Kiro's when the commit
// that last touched it was written by kiro-cli: every commit that only changes .kiro/ or docs/kiro-runs/, plus the
// build commits of the bone-builder agent listed below (each matches a run in docs/kiro-runs/). Data snapshots,
// images, the lockfile and the run logs themselves are left out. A few lines of reviewer fixes sit inside six of
// the listed commits (395b6f3, 9731e04, 4fce17c, b4fe9f3, 2bc7ce5, 4cb851b), so the share is approximate.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const git = (...args: string[]) => spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).stdout;

const builds = [
  '6cbb1cc', '1305216', '04477c1', 'cf6b3ef', 'ebb3120', '2d27a5e', '8b8de8a', '2fddbc1', 'e8354c3', '7d5bb65', '07e9e39',
  '492642c', '305982a', 'e379e74', 'd80f6b6', '395b6f3', 'fde6466', '083ceba', '2b11c42', '018751a', 'dab9e51', '9731e04',
  'd3162dd', '9a31e68', 'be0613d', '5396a66', '78da904', '4fce17c', 'a95d50e', 'b4fe9f3', '74ae9bf', '8943785',
  'cb72679', '2bc7ce5', '4cb851b', 'ae70dac', '9481386',
  '58795cf', '81bbb97', '2fa6a04', '6c48e71', '00f635d', '6016f19', '2e4c96f',
];
const kiro = new Set(builds);
for (const c of git('log', '--format=%h').split('\n').filter(Boolean)) {
  const files = git('show', '--name-only', '--format=', c).split('\n').filter(Boolean);
  if (files.length > 0 && files.every((f) => f.startsWith('.kiro/') || f.startsWith('docs/kiro-runs/'))) kiro.add(c.slice(0, 7));
}

const skip = /(\.png|\.jpg|\.woff2?|pnpm-lock\.yaml|foods\.json|recalls\.json|\.raw\.json|bone-spec\.schema\.json|^docs\/kiro-runs\/)/;
const counts = { kiro: { spec: 0, code: 0, other: 0 }, rest: { spec: 0, code: 0, other: 0 } };
for (const file of git('ls-files').split('\n').filter((f) => f && !skip.test(f))) {
  const kind = file.startsWith('.kiro/') ? 'spec' : /\.(ts|css|html)$/.test(file) ? 'code' : 'other';
  for (const m of git('blame', '--line-porcelain', '-w', 'HEAD', '--', file).matchAll(/^([0-9a-f]{40}) \d+ \d+/gm)) {
    counts[kiro.has((m[1] ?? '').slice(0, 7)) ? 'kiro' : 'rest'][kind]++;
  }
}
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
const all = sum(counts.kiro) + sum(counts.rest);
const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}%`;
console.log(`Kiro: ${sum(counts.kiro)} of ${all} lines (${pct(sum(counts.kiro), all)}), from ${kiro.size} commits`);
console.log(`  .kiro/: ${counts.kiro.spec} of ${counts.kiro.spec + counts.rest.spec}`);
console.log(`  code and tests (.ts, .css, .html): ${counts.kiro.code} of ${counts.kiro.code + counts.rest.code} (${pct(counts.kiro.code, counts.kiro.code + counts.rest.code)})`);
