// Checks the core boundary rules from .kiro/steering and the skeleton-contract design (the rules live in
// boundary-rules.ts, shared with the launcher's summon page).
// Usage: bun scripts/check-boundary.ts [coreDir]. Exits 1 and lists every violation.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBoundaryFiles } from './boundary-rules.ts';
import { domainWords } from './domain-words.ts';

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules') return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** Reads every file under the core folder and runs the shared rules on them. */
export function checkBoundary(coreDir: string): string[] {
  const files = Object.fromEntries(walk(coreDir).map((file) => [relative(coreDir, file).split(sep).join('/'), readFileSync(file, 'utf8')]));
  return checkBoundaryFiles(files, domainWords);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const coreDir = process.argv[2] ?? fileURLToPath(new URL('../packages/ossuary-core', import.meta.url));
  const problems = checkBoundary(coreDir);
  if (problems.length > 0) {
    console.error(`Core boundary broken (${problems.length}):\n${problems.map((p) => `  ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log('Core boundary holds.');
}
