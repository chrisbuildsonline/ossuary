// deriveLook: a typed name picks its own motif and palette, the same way every time (requirement 31).
// The launcher has no node_modules of its own; fast-check is a dev dependency of packages/ossuary-core.
import fc from '../../../../packages/ossuary-core/node_modules/fast-check';
import { describe, expect, it } from 'vitest';
import { buildSpec } from './build-spec';
import { DEFAULT_LOOK, deriveLook } from './look';
import { palettes } from './presets';

const MOTIFS = ['candle', 'ghost', 'hourglass'];
const NAMES = [
  'Fire extinguisher',
  'Smoke alarm battery',
  'Driving licence',
  'Contact lenses',
  'Fishing permit',
  'Tax return',
  'Dog vaccine',
  'Library card',
  'Water filter',
  'Season ticket',
  'Insurance policy',
  'Sunscreen',
  'Yoga mat',
  'Car tyres',
];

describe('deriveLook', () => {
  it('gives the same look for the same name, whatever its case or padding', () => {
    expect(deriveLook('Fire extinguisher')).toEqual(deriveLook('Fire extinguisher'));
    expect(deriveLook('  Fire Extinguisher ')).toEqual(deriveLook('fire extinguisher'));
  });

  it('gives the default look for a blank name', () => {
    expect(deriveLook('')).toEqual(DEFAULT_LOOK);
    expect(deriveLook('   ')).toEqual(DEFAULT_LOOK);
  });

  it('defaults to the first motif and the first palette, as the form starts', () => {
    expect(DEFAULT_LOOK).toEqual({ motif: 'candle', palette: palettes[0]?.id });
  });

  it('spreads different names over all three motifs and at least three palettes', () => {
    const looks = NAMES.map(deriveLook);
    expect(new Set(looks.map((l) => l.motif))).toEqual(new Set(MOTIFS));
    expect(new Set(looks.map((l) => l.palette)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(looks.map((l) => `${l.motif}/${l.palette}`)).size).toBeGreaterThanOrEqual(6);
  });

  it('does not give every one of the example names the look of the first preset', () => {
    expect(NAMES.map(deriveLook).filter((l) => l.motif === DEFAULT_LOOK.motif && l.palette === DEFAULT_LOOK.palette).length).toBeLessThan(NAMES.length / 2);
  });

  it('always names a known motif and palette, and the same string gives the same look twice (property)', () => {
    const ids = palettes.map((p) => p.id);
    fc.assert(
      fc.property(fc.string({ maxLength: 80 }), (name) => {
        const look = deriveLook(name);
        expect(MOTIFS).toContain(look.motif);
        expect(ids).toContain(look.palette);
        expect(deriveLook(name)).toEqual(look);
      }),
      { numRuns: 200 },
    );
  });

  it('reaches every motif and palette over many names (property over the sample space)', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) seen.add(`${deriveLook(`thing ${i}`).motif}/${deriveLook(`thing ${i}`).palette}`);
    expect(seen.size).toBe(12);
  });

  it('builds a valid spec for every name it is given', () => {
    for (const name of NAMES) {
      const look = deriveLook(name);
      const { spec, issues } = buildSpec({ name, lifespans: [{ label: name, amount: 1, unit: 'year' }], ...look });
      expect(issues).toEqual([]);
      expect(spec?.theme?.motif).toBe(look.motif);
    }
  });
});
