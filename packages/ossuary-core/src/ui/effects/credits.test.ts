// Requirement 12.1, 12.2 and 12.12: every ported file carries its credit, and nothing in effects/ has a domain word or a colour literal.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = fileURLToPath(new URL('./', import.meta.url));
const domainWords: string[] = JSON.parse(readFileSync(join(dir, '../../../../../scripts/domain-words.json'), 'utf8'));

/** The ported effects, file to Magic UI component. A task adds its row here before it adds the file. */
const ported: Record<string, string> = {
  'border-beam.ts': 'BorderBeam',
  'shimmer.ts': 'ShimmerButton',
  'beam.ts': 'AnimatedBeam',
  'ticker.ts': 'NumberTicker',
  'blur-fade.ts': 'BlurFade',
  'spotlight.ts': 'MagicCard',
  'dust.ts': 'Particles',
};

const sources = readdirSync(dir)
  .filter((name) => /\.(ts|css)$/.test(name) && !name.endsWith('.test.ts'))
  .map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }));

describe('credits', () => {
  it('lists every ported file and finds it on disk', () => {
    for (const file of Object.keys(ported)) expect(existsSync(join(dir, file)), file).toBe(true);
  });

  it('starts every ported .ts with the credit comment naming the Magic UI component, the site and the licence', () => {
    for (const [file, component] of Object.entries(ported)) {
      const first = readFileSync(join(dir, file), 'utf8').split('\n')[0];
      expect(first, file).toBe(`// Ported from Magic UI ${component} (https://magicui.design, MIT, (c) Magic UI) to plain TypeScript and CSS.`);
    }
  });

  it('has no ported file that is not listed (a new effect needs its credit row)', () => {
    const shared = ['motion.ts', 'index.ts', 'stubs.ts'];
    const unlisted = sources.filter((s) => s.name.endsWith('.ts') && !shared.includes(s.name) && !(s.name in ported)).map((s) => s.name);
    expect(unlisted).toEqual([]);
  });
});

describe('every file in effects/', () => {
  it('scans real files', () => {
    expect(sources.map((s) => s.name)).toEqual(expect.arrayContaining(['motion.ts', 'effects.css', 'index.ts']));
  });

  it('has no domain word, in code or in comments', () => {
    for (const s of sources) {
      for (const word of domainWords) expect(s.text.toLowerCase(), `${s.name}: ${word}`).not.toContain(word);
    }
  });

  it('has no colour literal: colours come from tokens', () => {
    for (const s of sources) {
      expect(s.text, s.name).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(s.text, s.name).not.toMatch(/\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i);
    }
  });
});
