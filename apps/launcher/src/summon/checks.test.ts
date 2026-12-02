import { describe, expect, it } from 'vitest';
import { type BoneSpec, parseBoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import words from '../../../../scripts/domain-words.json';
import { buildSpec } from './build-spec';
import { GENERIC_WORDS, MOTIF_ART, checkBoundary, checkEngine, checkSpecValid, coreMentions, ownWords } from './checks';
import { coreSources } from './core-sources';
import { palettes, presets } from './presets';

const now = { day: '2026-12-01' };
const built = presets.map((p) => {
  const spec = buildSpec({ name: p.name, lifespans: p.lifespans, motif: p.motif ?? 'candle', palette: palettes[0]?.id ?? 'ember' }).spec;
  if (!spec) throw new Error(`${p.name} did not build`);
  return { name: p.name, spec };
});
const passport = (): BoneSpec => structuredClone(built[0]?.spec as BoneSpec);

describe('core sources', () => {
  it('holds the core files as text, with paths relative to the core folder', () => {
    const paths = Object.keys(coreSources);
    expect(paths.length).toBeGreaterThan(150);
    expect(paths).toContain('src/engine/evaluate.ts');
    expect(paths).toContain('src/schema/bone-spec.ts');
    expect(paths.filter((p) => p.startsWith('.') || p.includes('node_modules'))).toEqual([]);
    expect(coreSources['src/engine/evaluate.ts']).toContain('export function evaluate');
  });
});

describe('the spec is valid', () => {
  it('passes for every preset, with parseBoneSpec', () => {
    for (const { name, spec } of built) {
      expect(checkSpecValid(spec), name).toEqual({ ok: true, text: 'The spec is valid' });
      expect(parseBoneSpec(spec).ok).toBe(true);
    }
  });

  it('fails with each issue in words for a spec the schema rejects', () => {
    const spec = passport();
    spec.lifespans[0]!.startField = 'nowhere';
    const r = checkSpecValid(spec);
    expect(r.ok).toBe(false);
    expect(r.text).toContain('lifespans[0].startField: No field named "nowhere".');
  });
});

describe('the core boundary holds', () => {
  it('passes on the real core sources and says how many files it checked', () => {
    const r = checkBoundary(coreSources, words);
    expect(r.ok).toBe(true);
    expect(r.count).toBe(Object.keys(coreSources).length);
    expect(r.text).toBe(`The core boundary holds (${r.count} files checked)`);
  });

  it('fails on a doctored source map, naming the problem', () => {
    const clock = checkBoundary({ ...coreSources, 'src/engine/clock.ts': 'export const t = () => new Date();' }, words);
    expect(clock.ok).toBe(false);
    expect(clock.text).toContain('src/engine/clock.ts: uses Date');

    const word = checkBoundary({ ...coreSources, 'src/ui/x.ts': '// a kettle' }, words);
    expect(word.ok).toBe(false);
    expect(word.text).toContain('src/ui/x.ts: mentions "kettle"');

    const app = checkBoundary({ ...coreSources, 'src/ui/y.ts': "import { x } from '../../../../apps/launcher/src/x';" }, words);
    expect(app.ok).toBe(false);
  });
});

describe('core files that mention the new app', () => {
  it('takes the words of the name and the labels, 3 letters or more, lower case, once each', () => {
    const spec = passport();
    spec.name = 'Gym Pass of AB';
    spec.lifespans[0]!.label = 'Gym membership';
    expect(ownWords(spec)).toEqual(['gym', 'pass', 'membership']);
  });

  it('ignores the generic words the skeleton uses itself, so "Domain name" counts nothing', () => {
    const spec = passport();
    spec.name = 'Domain name';
    spec.lifespans[0]!.label = 'Domain name';
    expect(ownWords(spec)).toEqual([]);
    const r = coreMentions(coreSources, spec);
    expect(r.count).toBe(0);
    expect(r.text).toBe('No distinctive words to look for');

    spec.name = 'Domain renewal';
    spec.lifespans[0]!.label = 'Start date of the next stage, last week or month';
    expect(ownWords(spec)).toEqual(['renewal', 'the', 'next']);
    for (const generic of GENERIC_WORDS) expect(generic).toBe(generic.toLowerCase());
    for (const word of ['name', 'item', 'date', 'day', 'week', 'month', 'year', 'start', 'started', 'lifespan', 'stage', 'ends', 'soon', 'last', 'alarm', 'domain', 'app', 'thing']) {
      expect(GENERIC_WORDS.has(word), word).toBe(true);
    }
  });

  it('counts 0 for every preset', () => {
    for (const { name, spec } of built) {
      const r = coreMentions(coreSources, spec);
      expect(r.count, `${name}: ${r.text} in ${r.files.join(', ')}`).toBe(0);
      expect(r.text).toMatch(/^0 core files mention /);
    }
  });

  it('counts 0 for names that only share words with the motif art or with test helpers', () => {
    for (const name of ['Smoke alarm battery', 'Fire extinguisher']) {
      const spec = passport();
      spec.name = name;
      spec.lifespans[0]!.label = name;
      const r = coreMentions(coreSources, spec);
      expect(r.count, `${name}: ${r.files.join(', ')}`).toBe(0);
      expect(r.text).toMatch(/^0 core files mention /);
    }
  });

  it('leaves out exactly the motif registry, the art that draws the motifs and test files', () => {
    expect([...MOTIF_ART]).toEqual(['src/ui/motifs/', 'src/ui/elements/oss-decay.ts', '.test.ts']);
    const spec = passport();
    spec.name = 'Smoke alarm';
    spec.lifespans[0]!.label = 'Smoke alarm';
    const base = { 'src/engine/clock.ts': 'export const a = 1;' };
    expect(coreMentions({ ...base, 'src/ui/motifs/candle.ts': 'const s = "smoke";' }, spec).count).toBe(0);
    expect(coreMentions({ ...base, 'src/ui/elements/oss-decay.ts': 'const s = "smoke";' }, spec).count).toBe(0);
    expect(coreMentions({ ...base, 'src/ui/elements/gutter.test.ts': 'const s = "smoke";' }, spec).count).toBe(0);
    // Any other file still counts, even next to the motif art.
    expect(coreMentions({ ...base, 'src/ui/a.ts': 'const s = "smoke";' }, spec).files).toEqual(['src/ui/a.ts']);
    expect(coreMentions({ ...base, 'src/ui/elements/oss-item.ts': 'const s = "smoke";' }, spec).count).toBe(1);
    expect(coreMentions({ ...base, 'src/ui/motifs-extra.ts': 'const s = "smoke";' }, spec).count).toBe(1);
  });

  it('keeps the boundary check on the motif art: a domain word there still fails it', () => {
    const doctored = { ...coreSources, 'src/ui/motifs/candle.ts': 'const x = "kettle";' };
    const r = checkBoundary(doctored, words);
    expect(r.ok).toBe(false);
    expect(r.text).toContain('src/ui/motifs/candle.ts: mentions "kettle"');
  });

  it('counts the files of a doctored source map, whatever the case, as whole words, and not words in comments', () => {
    const spec = passport();
    const doctored = {
      ...coreSources,
      'src/ui/a.ts': 'const desk = "A PASSPORT desk";',
      'src/ui/b.ts': 'const x = "passports";',
      'src/ui/c.ts': '// my Passport\n/* a passport */ const y = 1;',
      'gallery/d.json': '{ "name": "Passport" }',
    };
    const r = coreMentions(doctored, spec);
    expect(r.files).toEqual(['src/ui/a.ts', 'gallery/d.json']);
    expect(r.count).toBe(2);
    expect(r.text).toBe('2 core files mention passport');
    expect(coreMentions({ ...coreSources, 'src/ui/a.ts': 'const x = "passport";' }, spec).text).toBe('1 core file mentions passport');
  });
});

describe('the engine counted a first item', () => {
  it('shows the first lifespan and its days left, for every preset', () => {
    for (const { name, spec } of built) {
      const r = checkEngine(spec, now);
      expect(r.ok, name).toBe(true);
      expect(r.text).toMatch(new RegExp(`^The engine counted a first item: ${spec.lifespans[0]?.label}: \\d+ days? left$`));
    }
    expect(checkEngine(passport(), now)).toEqual({ ok: true, text: 'The engine counted a first item: Passport: 3653 days left', count: 3653 });
  });

  it('uses the clock it is given, not its own', () => {
    // 10 years from 2026-12-01 hold the leap days of 2028, 2032 and 2036; from 2030-02-15 only 2032 and 2036.
    expect(checkEngine(passport(), { day: '2030-02-15' }).count).toBe(3652);
  });

  it('fails with the engine error for a spec whose start field cannot be filled', () => {
    const spec = passport();
    spec.lifespans[0]!.startField = 'nowhere';
    const r = checkEngine(spec, now);
    expect(r.ok).toBe(false);
    expect(r.text).toContain('The engine could not count a first item');
    expect(r.text).toContain('nowhere: This is required.');
  });

  it('fails for a clock that is not a real day', () => {
    const r = checkEngine(passport(), { day: '2026-13-40' });
    expect(r.ok).toBe(false);
    expect(r.text).toContain('now.day');
  });
});
