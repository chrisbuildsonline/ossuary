// The three checks of the ritual, as plain functions with no DOM. Each returns its result in words. The page passes the
// clock in: nothing here reads the time.
import { type Evaluation, type Now, evaluate } from '../../../../packages/ossuary-core/src/engine/index.ts';
import { type BoneSpec, type Item, parseBoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
// The shared rules of hook:boundary (scripts/boundary-rules.ts).
import { checkBoundaryFiles } from '../../../../scripts/boundary-rules.ts';
import { fillItem } from './item-fill';

export interface CheckResult {
  ok: boolean;
  /** The result in words, for the row of the checks list. */
  text: string;
  /** The number a row counts up to: files checked, or days left. */
  count?: number;
}

type Sources = Readonly<Record<string, string>>;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** The first few problems, then how many more. */
const some = (problems: readonly string[], shown = 3) =>
  problems.slice(0, shown).join('; ') + (problems.length > shown ? ` (and ${problems.length - shown} more)` : '');

/** 1. The spec is valid: the same parseBoneSpec behind bone-forge's validate_spec. */
export function checkSpecValid(spec: unknown): CheckResult {
  const r = parseBoneSpec(spec);
  if (r.ok) return { ok: true, text: 'The spec is valid' };
  return { ok: false, text: `The spec is not valid: ${some(r.error.map((e) => (e.path === '' ? e.message : `${e.path}: ${e.message}`)))}` };
}

/** 2. The core boundary holds: the rules of hook:boundary over the bundled core sources. */
export function checkBoundary(sources: Sources, words: readonly string[]): CheckResult {
  const count = Object.keys(sources).length;
  const problems = checkBoundaryFiles(sources, words);
  if (problems.length === 0) return { ok: true, text: `The core boundary holds (${count} files checked)`, count };
  return { ok: false, text: `The core boundary is broken: ${some(problems)}`, count };
}

/**
 * Words the skeleton uses about itself. A name made of them ("Domain name") says nothing distinctive, so they are not counted
 * as mentions of the new app.
 */
export const GENERIC_WORDS: ReadonlySet<string> = new Set(
  ['name', 'item', 'date', 'day', 'week', 'month', 'year', 'start', 'started', 'lifespan', 'stage', 'ends', 'soon', 'last', 'alarm', 'domain', 'app', 'thing'].flatMap(
    (w) => [w, `${w}s`],
  ),
);

/** The distinctive words of the app's own name and lifespan labels: 3 letters or more, lower case, each once, minus generic words. */
export function ownWords(spec: BoneSpec): string[] {
  const text = [spec.name, ...spec.lifespans.map((l) => l.label)].join(' ');
  return [...new Set((text.match(/\p{L}{3,}/gu) ?? []).map((w) => w.toLowerCase()))].filter((w) => !GENERIC_WORDS.has(w));
}

/** Source without comments, so a comment that says "pass focus" is not a mention. Other file types are read whole. */
function withoutComments(path: string, text: string): string {
  if (path.endsWith('.ts')) return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  if (path.endsWith('.css')) return text.replace(/\/\*[\s\S]*?\*\//g, '');
  return text;
}

/**
 * Core paths the mention count does not read: the motif registry and the art that draws the motifs (`src/ui/motifs/`, and the
 * decay element that styles and animates them), plus test files. Motif art names its own shapes (a candle's flame and smoke, a
 * ghost's spirit, the hourglass's sand), so a word found there is the art's vocabulary and not domain logic. Tests name their own
 * helpers (a `fire` function in a test is not a fire extinguisher). A folder ends with `/`, a suffix starts with `.`, anything
 * else is one file. This only changes the count: `checkBoundary` still reads every file, so a domain word in motif art still fails
 * "The core boundary holds".
 */
export const MOTIF_ART: readonly string[] = ['src/ui/motifs/', 'src/ui/elements/oss-decay.ts', '.test.ts'];

const isMotifArt = (path: string): boolean =>
  MOTIF_ART.some((entry) => (entry.endsWith('/') ? path.startsWith(entry) : entry.startsWith('.') ? path.endsWith(entry) : path === entry));

/**
 * Counts the core files that use the app's own words in code or data, as whole words in any case. Comments do not count and
 * "card" is not "car". Motif art and tests are left out (MOTIF_ART). Reported, never a failure.
 */
export function coreMentions(sources: Sources, spec: BoneSpec): { count: number; words: string[]; files: string[]; text: string } {
  const words = ownWords(spec);
  const mention = new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
  const files =
    words.length === 0
      ? []
      : Object.entries(sources)
          .filter(([path, text]) => !isMotifArt(path) && mention.test(withoutComments(path, text)))
          .map(([path]) => path);
  const count = files.length;
  return {
    count,
    words,
    files,
    text: words.length === 0 ? 'No distinctive words to look for' : `${count} core ${count === 1 ? 'file mentions' : 'files mention'} ${words.join(', ')}`,
  };
}

/** An item that fills every field of the spec: see fillItem. */
const firstItem = (spec: BoneSpec, day: string): Item => fillItem(spec, day);

/** 3. The engine counted a first item: `evaluate` on an item started on the page's day. */
export function checkEngine(spec: BoneSpec, now: Now): CheckResult {
  const r = evaluate(spec, firstItem(spec, now.day), now);
  if (!r.ok) {
    return { ok: false, text: `The engine could not count a first item: ${some(r.error.map((e) => (e.path === '' ? e.message : `${e.path}: ${e.message}`)))}` };
  }
  const first: Evaluation['lifespans'][number] | undefined = r.value.lifespans[0];
  if (!first) return { ok: false, text: 'The engine could not count a first item: the spec has no lifespan.' };
  const days = first.remaining.days;
  const left = days >= 0 ? `${plural(days, 'day', 'days')} left` : `${plural(-days, 'day', 'days')} past`;
  return { ok: true, text: `The engine counted a first item: ${first.label}: ${left}`, count: days };
}
