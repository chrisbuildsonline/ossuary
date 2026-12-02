import { describe, expect, it } from 'vitest';
// The launcher has no node_modules of its own; fast-check is a dev dependency of packages/ossuary-core.
import fc from '../../../../packages/ossuary-core/node_modules/fast-check';
import { parseBoneSpec } from '../../../../packages/ossuary-core/src/schema';
import lich from '../../../library-lich/bone.json';
import pantry from '../../../pantry-reaper/bone.json';
import wraith from '../../../warranty-wraith/bone.json';
import template from '../../../../tools/bone-forge/template/bone.json';
import { type SummonInput, type Unit, RESERVED_IDS, buildSpec, slugId } from './build-spec';
import { palettes, presets } from './presets';

const input = (over: Partial<SummonInput> = {}): SummonInput => ({
  name: 'Passport',
  lifespans: [{ label: 'Validity', amount: 10, unit: 'year' }],
  motif: 'candle',
  palette: 'ember',
  ...over,
});
const bad = (over: Record<string, unknown>) => buildSpec({ ...input(), ...over } as unknown as SummonInput);
const stagesOf = (amount: number, unit: Unit) =>
  buildSpec(input({ lifespans: [{ label: 'Span', amount, unit }] })).spec?.lifespans[0]?.stages.map((s) => [s.id, s.tone, s.enterAtDays]);

describe('presets and palettes', () => {
  it('offers the four presets, each with 1 to 4 lifespans', () => {
    expect(presets.map((p) => p.name)).toEqual(['Passport', 'Gym pass', 'Sourdough starter', 'Car inspection']);
    for (const p of presets) {
      expect(p.lifespans.length).toBeGreaterThanOrEqual(1);
      expect(p.lifespans.length).toBeLessThanOrEqual(4);
    }
  });

  it('sets the end word "Due" only on Library Lich: Pantry Reaper, Warranty Wraith and every summoned app keep "Expires"', () => {
    const words = (spec: { lifespans: readonly object[] }) => spec.lifespans.map((l) => (l as { endWord?: string }).endWord);
    expect(words(lich)).toEqual(['Due']);
    expect(words(pantry).every((w) => w === undefined)).toBe(true);
    expect(words(wraith).every((w) => w === undefined)).toBe(true);
    expect(words(template).every((w) => w === undefined)).toBe(true);
    for (const p of presets) expect(words(buildSpec(input({ name: p.name, lifespans: p.lifespans })).spec ?? { lifespans: [{ endWord: '?' }] })).not.toContain('Due');
  });

  it('takes the palettes from the apps and the launcher by reference', () => {
    expect(palettes.map((p) => p.id)).toEqual(['ember', 'spectral', 'slate', 'verdigris']);
    expect(palettes.map((p) => p.name)).toEqual(['Ember', 'Spectral', 'Slate', 'Verdigris']);
    const by = (id: string) => palettes.find((p) => p.id === id)?.theme;
    expect(by('ember')).toMatchObject({ accent: pantry.theme.accent, canvas: pantry.theme.canvas, display: 'fraunces' });
    expect(by('spectral')).toMatchObject({ accent: wraith.theme.accent, canvas: wraith.theme.canvas, display: 'space-grotesk' });
    expect(by('verdigris')).toMatchObject({ accent: lich.theme.accent, accentTint: lich.theme.accentTint, canvas: lich.theme.canvas });
    expect(by('slate')).toMatchObject({ accent: '#3657c9', accentInk: '#3657c9', accentTint: '#e8edfa', canvas: '#eef0f4', display: 'inter' });
  });

  it('builds a valid spec for every preset, motif and palette', () => {
    for (const p of presets) {
      for (const motif of ['candle', 'ghost', 'hourglass'] as const) {
        for (const palette of palettes) {
          const r = buildSpec({ name: p.name, lifespans: p.lifespans, motif, palette: palette.id });
          expect(r.issues, `${p.name} ${motif} ${palette.id}`).toEqual([]);
          expect(r.spec && parseBoneSpec(r.spec).ok).toBe(true);
        }
      }
    }
  });
});

describe('the id', () => {
  it.each([
    ['Passport', 'passport'],
    ['Gym Pass', 'gym-pass'],
    ['Café Crème', 'cafe-creme'],
    ['  Car -- inspection!  ', 'car-inspection'],
    ['!!!', 'thing'],
    ['日本', 'thing'],
    ['123 Club', 'a-123-club'],
  ])('slugs %j to %j', (name, id) => {
    expect(slugId(name)).toBe(id);
    expect(buildSpec(input({ name })).spec?.id).toBe(id);
  });

  it('is at most 40 characters and always matches the schema pattern', () => {
    expect(slugId('x'.repeat(100))).toHaveLength(40);
    fc.assert(
      fc.property(fc.string({ maxLength: 120 }), (name) => {
        const id = slugId(name);
        expect(id).toMatch(/^[a-z][a-z0-9-]*$/);
        expect(id.length).toBeLessThanOrEqual(40);
        expect(id.endsWith('-')).toBe(false);
      }),
    );
  });

  it('is an issue, with no spec, for the folder of a built-in app or a launcher name', () => {
    expect(RESERVED_IDS).toEqual(['pantry-reaper', 'warranty-wraith', 'library-lich', 'launcher', 'summon', 'summoned']);
    for (const name of ['Pantry Reaper', 'warranty-wraith', 'LIBRARY LICH', 'Launcher', 'Summon', 'Summoned']) {
      const r = buildSpec(input({ name }));
      expect(r.spec).toBeUndefined();
      expect(r.issues).toHaveLength(1);
      expect(r.issues[0]).toMatch(/^id: .*different name/);
    }
  });
});

describe('the entity and lifespans', () => {
  it('has a required name field, labelled "Name" whatever was typed, as the title field', () => {
    for (const typed of [' Gym Pass ', 'Passport', 'Smoke alarm battery']) {
      const spec = buildSpec(input({ name: typed })).spec;
      expect(spec?.entity.titleField).toBe('name');
      expect(spec?.entity.fields[0]).toEqual({ key: 'name', kind: 'text', label: 'Name', required: true });
      expect(spec?.name).toBe(typed.trim());
    }
    for (const p of presets) {
      expect(buildSpec(input({ name: p.name, lifespans: p.lifespans })).spec?.entity.fields[0]?.label).toBe('Name');
    }
  });

  it('adds one required date field per lifespan, labelled by count', () => {
    const one = buildSpec(input()).spec;
    expect(one?.entity.fields.slice(1)).toEqual([{ key: 'start_1', kind: 'date', label: 'Start date', required: true }]);
    const two = buildSpec(
      input({ lifespans: [{ label: 'Feed', amount: 7, unit: 'day' }, { label: 'Jar', amount: 3, unit: 'month' }] }),
    ).spec;
    expect(two?.entity.fields.slice(1).map((f) => [f.key, f.label, f.kind, f.required])).toEqual([
      ['start_1', 'Start of Feed', 'date', true],
      ['start_2', 'Start of Jar', 'date', true],
    ]);
  });

  it('words the date fields so they read naturally for every preset and default label, never "started on"', () => {
    for (const p of presets) {
      const fields = buildSpec(input({ name: p.name, lifespans: p.lifespans })).spec?.entity.fields.slice(1) ?? [];
      const labels = fields.map((f) => f.label);
      expect(labels, p.name).toEqual(p.lifespans.length === 1 ? ['Start date'] : p.lifespans.map((l) => `Start of ${l.label}`));
      for (const label of labels) expect(label).not.toMatch(/started on|\bby\b/i);
    }
    const added = ['Renewal', 'Reminder', 'Grace period', 'Review'].map((label) => ({ label, amount: 1, unit: 'month' as const }));
    expect(buildSpec(input({ lifespans: added })).spec?.entity.fields.slice(1).map((f) => f.label)).toEqual([
      'Start of Renewal',
      'Start of Reminder',
      'Start of Grace period',
      'Start of Review',
    ]);
  });

  it('words the Sourdough starter preset so its labels read after "Start of"', () => {
    expect(presets.find((p) => p.name === 'Sourdough starter')?.lifespans.map((l) => l.label)).toEqual(['Feed', 'Discard']);
  });

  it.each([1, 2, 3, 4])('builds %i lifespans with a duration base, a start field and no rules', (n) => {
    const lifespans = Array.from({ length: n }, (_, i) => ({ label: `Span ${i + 1}`, amount: i + 1, unit: 'week' as const }));
    const r = buildSpec(input({ lifespans }));
    expect(r.issues).toEqual([]);
    expect(r.spec?.lifespans).toHaveLength(n);
    r.spec?.lifespans.forEach((l, i) => {
      expect(l).toMatchObject({ label: `Span ${i + 1}`, startField: `start_${i + 1}`, base: { type: 'duration', amount: i + 1, unit: 'week' } });
      expect(l.rules).toBeUndefined();
    });
  });

  it('gives each of the four units its own base unit', () => {
    for (const unit of ['day', 'week', 'month', 'year'] as const) {
      expect(buildSpec(input({ lifespans: [{ label: 'Span', amount: 2, unit }] })).spec?.lifespans[0]?.base).toMatchObject({ unit, amount: 2 });
    }
  });

  it('gives ids that are unique within the spec, also for the same or unusable labels', () => {
    const labels = ['Renew', 'renew', 'RENEW', '!!!'];
    const spec = buildSpec(input({ lifespans: labels.map((label) => ({ label, amount: 1, unit: 'day' as const })) })).spec;
    const ids = spec?.lifespans.map((l) => l.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    expect(ids?.[0]).toBe('renew');
    expect(ids?.[1]).toBe('renew_2');
  });
});

describe('stage scaling', () => {
  it('scales the thresholds to the duration, up to the caps of 90 days (soon) and 7 days (urgent)', () => {
    const labelled = (soon: number, urgent: number) => [
      ['fresh', 'fresh', undefined],
      ['soon', 'soon', soon],
      ['urgent', 'urgent', urgent],
      ['ended', 'dead', undefined],
    ];
    expect(stagesOf(1, 'week')).toEqual(labelled(2, 1));
    expect(stagesOf(100, 'day')).toEqual(labelled(25, 7)); // 7% of 100 is exactly 7, not 8
    expect(stagesOf(1, 'month')).toEqual(labelled(8, 3));
    expect(stagesOf(6, 'month')).toEqual(labelled(45, 7)); // 7% of 180 is 13, capped at 7
    expect(stagesOf(1, 'year')).toEqual(labelled(90, 7)); // 25% is 92 and 7% is 26: both capped
    expect(stagesOf(10, 'year')).toEqual(labelled(90, 7)); // a 4-month-old passport is not in its last days
  });

  it('keeps a 10-year passport "Active" until 90 days before the end and "Last days" only in the last week', () => {
    const stages = buildSpec(input()).spec?.lifespans[0]?.stages ?? [];
    expect(stages.map((s) => [s.label, s.enterAtDays])).toEqual([
      ['Active', undefined],
      ['Ending soon', 90],
      ['Last days', 7],
      ['Ended', undefined],
    ]);
  });

  it('drops the urgent stage when it would not fall below soon', () => {
    expect(stagesOf(1, 'day')).toEqual([['fresh', 'fresh', undefined], ['soon', 'soon', 1], ['ended', 'dead', undefined]]);
    expect(stagesOf(3, 'day')).toEqual([['fresh', 'fresh', undefined], ['soon', 'soon', 1], ['ended', 'dead', undefined]]);
  });

  it('labels the stages in plain words', () => {
    const labels = buildSpec(input()).spec?.lifespans[0]?.stages.map((s) => s.label);
    expect(labels).toEqual(['Active', 'Ending soon', 'Last days', 'Ended']);
    const first = buildSpec(input()).spec?.lifespans[0]?.stages[0];
    expect(first).toMatchObject({ id: 'fresh', tone: 'fresh' });
  });

  it('always has at least two stages, falling thresholds and a valid spec, for any amount and unit', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 999 }), fc.constantFrom('day', 'week', 'month', 'year'), (amount, unit) => {
        const r = buildSpec(input({ lifespans: [{ label: 'Span', amount, unit }] }));
        expect(r.issues).toEqual([]);
        const stages = r.spec?.lifespans[0]?.stages ?? [];
        expect(stages.length).toBeGreaterThanOrEqual(2);
        expect(stages[0]?.enterAtDays).toBeUndefined();
        expect(stages.at(-1)).toMatchObject({ tone: 'dead' });
        expect(stages.at(-1)?.enterAtDays).toBeUndefined();
        const thresholds = stages.slice(1, -1).map((s) => s.enterAtDays as number);
        thresholds.forEach((t, i) => {
          expect(t).toBeGreaterThanOrEqual(1);
          if (i > 0) expect(t).toBeLessThan(thresholds[i - 1] as number);
        });
      }),
    );
  });

  it('caps "Ending soon" at 90 days and "Last days" at 7 days, for any amount and unit', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 999 }), fc.constantFrom('day', 'week', 'month', 'year'), (amount, unit) => {
        const r = buildSpec(input({ lifespans: [{ label: 'Span', amount, unit }] }));
        expect(r.issues).toEqual([]);
        const stages = r.spec?.lifespans[0]?.stages ?? [];
        const at = (id: string) => stages.find((s) => s.id === id)?.enterAtDays;
        const soon = at('soon');
        const urgent = at('urgent');
        expect(soon).toBeDefined();
        expect(soon as number).toBeGreaterThanOrEqual(1);
        expect(soon as number).toBeLessThanOrEqual(90);
        if (urgent !== undefined) {
          expect(urgent).toBeGreaterThanOrEqual(1);
          expect(urgent).toBeLessThanOrEqual(7);
          expect(urgent).toBeLessThan(soon as number);
        }
        // The thresholds fall in the order the stages come, and the last stage is dead with none.
        const all = stages.slice(1, -1).map((s) => s.enterAtDays as number);
        expect(all).toEqual([...all].sort((a, b) => b - a));
        expect(new Set(all).size).toBe(all.length);
        expect(stages.at(-1)).toMatchObject({ tone: 'dead' });
      }),
      { numRuns: 300 },
    );
  });

  it('keeps thresholds at most 9999 so a very long lifespan stays valid', () => {
    expect(buildSpec(input({ lifespans: [{ label: 'Span', amount: 999, unit: 'year' }] })).issues).toEqual([]);
  });
});

describe('theme and copy', () => {
  it('writes the palette and the motif into the theme', () => {
    const spec = buildSpec(input({ motif: 'ghost', palette: 'spectral' })).spec;
    expect(spec?.theme).toMatchObject({
      accent: wraith.theme.accent,
      accentInk: wraith.theme.accentInk,
      accentTint: wraith.theme.accentTint,
      canvas: wraith.theme.canvas,
      display: 'space-grotesk',
      motif: 'ghost',
      emptyArt: 'ghost-parcel',
    });
  });

  it('writes the copy from the name', () => {
    expect(buildSpec(input({ name: 'Gym Pass' })).spec?.copy).toEqual({
      emptyTitle: 'No Gym Pass yet.',
      emptyBody: 'Add your first Gym Pass.',
      addLabel: 'Add Gym Pass',
    });
  });
});

describe('determinism and validation', () => {
  it('returns the same spec for the same input, without touching the input', () => {
    const i = input({ name: 'Car inspection' });
    const copy = structuredClone(i);
    expect(JSON.stringify(buildSpec(i))).toBe(JSON.stringify(buildSpec(i)));
    expect(i).toEqual(copy);
  });

  it('returns every problem as "path: message", and no spec, for a name too long for the copy built from it', () => {
    const r = buildSpec(input({ name: 'x'.repeat(70) }));
    expect(r.spec).toBeUndefined();
    expect(r.issues.length).toBeGreaterThan(0);
    for (const issue of r.issues) expect(issue).toMatch(/^[^:]+: .+/);
  });
});

describe('bad input', () => {
  it('has an issue for a blank name', () => {
    for (const name of ['', '   ']) {
      const r = buildSpec(input({ name }));
      expect(r.spec).toBeUndefined();
      expect(r.issues).toEqual([expect.stringMatching(/^name: /)]);
    }
  });

  it('has an issue for 0 or more than 4 lifespans', () => {
    const one = { label: 'A', amount: 1, unit: 'day' as const };
    expect(buildSpec(input({ lifespans: [] }))).toEqual({ issues: [expect.stringMatching(/^lifespans: .*1 to 4/)] });
    expect(buildSpec(input({ lifespans: [one, one, one, one, one] }))).toEqual({ issues: [expect.stringMatching(/^lifespans: .*1 to 4/)] });
  });

  it('has an issue for a blank label', () => {
    const r = buildSpec(input({ lifespans: [{ label: '  ', amount: 1, unit: 'day' }] }));
    expect(r.spec).toBeUndefined();
    expect(r.issues).toEqual([expect.stringMatching(/^lifespans\[0\]\.label: /)]);
  });

  it.each([0, 1000, 2.5, -3, Number.NaN, Number.POSITIVE_INFINITY, '5'])('has an issue for the amount %j', (amount) => {
    const r = bad({ lifespans: [{ label: 'A', amount, unit: 'day' }] });
    expect(r.spec).toBeUndefined();
    expect(r.issues).toEqual([expect.stringMatching(/^lifespans\[0\]\.amount: /)]);
  });

  it('has an issue for an unknown unit, motif or palette', () => {
    expect(bad({ lifespans: [{ label: 'A', amount: 1, unit: 'decade' }] }).issues).toEqual([expect.stringMatching(/^lifespans\[0\]\.unit: /)]);
    expect(bad({ motif: 'bat' }).issues).toEqual([expect.stringMatching(/^motif: /)]);
    expect(bad({ palette: 'neon' }).issues).toEqual([expect.stringMatching(/^palette: /)]);
  });

  it('reports one issue per problem, all at once', () => {
    const r = bad({
      name: '',
      motif: 'bat',
      palette: 'neon',
      lifespans: [{ label: '', amount: 0, unit: 'decade' }, { label: 'B', amount: 1.5, unit: 'day' }],
    });
    expect(r.spec).toBeUndefined();
    expect(r.issues).toHaveLength(7);
  });

  it('never throws on any input', () => {
    fc.assert(fc.property(fc.anything(), (x) => { buildSpec(x as SummonInput); }));
  });
});
