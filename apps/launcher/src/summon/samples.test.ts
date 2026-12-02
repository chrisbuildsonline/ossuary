// buildSamples: three sample items for a summoned app, one that has plenty of time, one that ends soon and one that is dead.
import { describe, expect, it } from 'vitest';
import fc from '../../../../packages/ossuary-core/node_modules/fast-check';
import { evaluate } from '../../../../packages/ossuary-core/src/engine/index.ts';
import type { BoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { type SummonInput, type Unit, buildSpec } from './build-spec';
import { palettes, presets } from './presets';
import { buildSamples, sampleNames } from './samples';

const TODAY = '2026-12-01';

function specOf(over: Partial<SummonInput> = {}): BoneSpec {
  const r = buildSpec({
    name: 'Passport',
    lifespans: [{ label: 'Validity', amount: 10, unit: 'year' }],
    motif: 'candle',
    palette: palettes[0]?.id ?? 'ember',
    ...over,
  });
  if (!r.spec) throw new Error(r.issues.join('; '));
  return r.spec;
}

/** The first lifespan of each sample, as the engine counts it on `today`. */
function firsts(spec: BoneSpec, today = TODAY) {
  return buildSamples(spec, today).map((item) => {
    const r = evaluate(spec, item, { day: today, minuteOfDay: 0 });
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    const first = r.value.lifespans[0];
    if (!first) throw new Error('no lifespan');
    return first;
  });
}

/** Asserts the three samples: first stage with at least half left, the last stage before dead, and dead. */
function expectThree(spec: BoneSpec, today = TODAY): void {
  const stages = spec.lifespans[0]?.stages ?? [];
  const last = stages.length - 1;
  const [plenty, soon, dead] = firsts(spec, today);
  // A one-day lifespan is already in its soon stage on its first day, so only then is "plenty" not in the first stage.
  expect(plenty?.fraction).toBe(1);
  expect(plenty?.stage.index).toBe((plenty?.remaining.days ?? 0) <= (stages[1]?.enterAtDays ?? 0) ? 1 : 0);
  if ((plenty?.remaining.days ?? 0) > 1) expect(plenty?.stage.index).toBe(0);
  expect(soon?.stage.index).toBe(Math.max(last - 1, 0));
  expect(soon?.stage.tone).not.toBe('dead');
  expect(soon?.remaining.days).toBeGreaterThanOrEqual(0);
  expect(dead?.stage.index).toBe(last);
  expect(dead?.stage.tone).toBe('dead');
  expect(dead?.remaining.days).toBeLessThan(0);
}

describe('buildSamples', () => {
  it('returns three items for every preset: plenty of time, ending soon and dead', () => {
    for (const p of presets) {
      const spec = specOf({ name: p.name, lifespans: p.lifespans });
      expect(buildSamples(spec, TODAY), p.name).toHaveLength(3);
      expectThree(spec);
    }
  });

  it('works for one to four lifespans, every unit and every motif, and the first lifespan decides', () => {
    const units: Unit[] = ['day', 'week', 'month', 'year'];
    for (const n of [1, 2, 3, 4]) {
      for (const unit of units) {
        const lifespans = Array.from({ length: n }, (_, i) => ({ label: `Span ${i + 1}`, amount: i === 0 ? 3 : 20 + i, unit }));
        for (const motif of ['candle', 'ghost', 'hourglass'] as const) expectThree(specOf({ lifespans, motif }));
      }
    }
    const spec = specOf({ lifespans: [{ label: 'A', amount: 2, unit: 'week' }, { label: 'B', amount: 5, unit: 'year' }] });
    for (const item of buildSamples(spec, TODAY)) expect(item.start_2).toBe(item.start_1);
  });

  it('handles a one-day lifespan, which has only a first stage, a soon stage and dead', () => {
    expectThree(specOf({ lifespans: [{ label: 'Day pass', amount: 1, unit: 'day' }] }));
  });

  it('holds for any amount and unit, on any day', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 999 }),
        fc.constantFrom('day', 'week', 'month', 'year'),
        fc.integer({ min: 0, max: 4000 }),
        (amount, unit, offset) => {
          const day = new Date(Date.UTC(2020, 0, 1) + offset * 86_400_000).toISOString().slice(0, 10);
          expectThree(specOf({ lifespans: [{ label: 'Span', amount, unit }] }), day);
        },
      ),
      { numRuns: 120 },
    );
  });

  it('fills every required field and names the samples for the app', () => {
    const spec = specOf({ name: 'Sourdough starter', lifespans: presets[2]?.lifespans ?? [] });
    const items = buildSamples(spec, TODAY);
    expect(items.map((i) => i.name)).toEqual(['My sourdough starter', 'Spare sourdough starter', 'Old sourdough starter']);
    for (const item of items) {
      for (const f of spec.entity.fields) if (f.required) expect(item[f.key], f.key).toBeDefined();
    }
    // Not the words of the stages, which the pill already says.
    const generic = ['Plenty of time', 'Ending soon', 'Already ended'];
    expect(items.map((i) => i.name)).not.toEqual(expect.arrayContaining(generic));
  });

  it('names the samples "My", "Spare" and "Old" with the name, for "Passport" and the other presets', () => {
    const passport = buildSamples(specOf(), TODAY).map((i) => i.name);
    expect(passport).toEqual(['My passport', 'Spare passport', 'Old passport']);
    const names = (name: string) => sampleNames(name);
    expect(names('Gym pass')).toEqual(['My gym pass', 'Spare gym pass', 'Old gym pass']);
    expect(names('Car inspection')[0]).toBe('My car inspection');
    // An acronym or a name with its own capitals stays as typed.
    expect(names('TV')).toEqual(['My TV', 'Spare TV', 'Old TV']);
    expect(names('iPhone')).toEqual(['My iPhone', 'Spare iPhone', 'Old iPhone']);
    expect(names('  Library card  ')[1]).toBe('Spare library card');
  });

  it('keeps every sample name within the 80 characters of the schema, for any name', () => {
    expect(sampleNames('x'.repeat(64)).every((n) => n.length <= 80)).toBe(true);
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 64 }), (name) => {
        for (const n of sampleNames(name)) expect(n.length).toBeLessThanOrEqual(80);
      }),
    );
    const long = specOf({ name: 'W'.repeat(64) });
    for (const item of buildSamples(long, TODAY)) expect(String(item.name).length).toBeLessThanOrEqual(80);
  });

  it('is deterministic for the same day, and moves with the day it is given', () => {
    const spec = specOf();
    expect(buildSamples(spec, TODAY)).toEqual(buildSamples(spec, TODAY));
    const later = buildSamples(spec, '2027-03-01');
    expect(later).not.toEqual(buildSamples(spec, TODAY));
    expect(later[0]?.start_1).toBe('2027-03-01');
    expect(buildSamples(spec, TODAY)[0]?.start_1).toBe(TODAY);
  });
});

describe('buildSamples: where each one is kept', () => {
  const placeOf = (spec: BoneSpec) => buildSamples(spec, TODAY).map((item) => item.place);

  it('gives the samples the places in order: first, second, third', () => {
    expect(placeOf(specOf({ places: ['Drawer', 'Safe', 'Travel bag'] }))).toEqual(['drawer', 'safe', 'travel-bag']);
  });

  it('wraps back to the first place when there are fewer places than samples', () => {
    expect(placeOf(specOf({ places: ['Drawer', 'Safe'] }))).toEqual(['drawer', 'safe', 'drawer']);
    expect(placeOf(specOf({ places: ['Drawer'] }))).toEqual(['drawer', 'drawer', 'drawer']);
  });

  it('keeps only the first three of six places', () => {
    expect(placeOf(specOf({ places: ['a1', 'b2', 'c3', 'd4', 'e5', 'f6'] }))).toEqual(['a1', 'b2', 'c3']);
  });

  it('sets no place key when the spec has no place field', () => {
    for (const item of buildSamples(specOf(), TODAY)) expect('place' in item).toBe(false);
  });

  it('reaches the same stages as without places, for every preset, and stays deterministic', () => {
    for (const p of presets) {
      const spec = specOf({ name: p.name, lifespans: p.lifespans, places: ['Drawer', 'Safe', 'Travel bag'] });
      expectThree(spec);
      expect(buildSamples(spec, TODAY)).toEqual(buildSamples(spec, TODAY));
    }
  });
});
