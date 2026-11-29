// The bone spec, parsed from bone.json, the local wall clock as the engine's `now`, and the optional samples.json.
import { type Now, formatIsoDay, fromDayNumber, toDayNumber } from '@ossuary/core/engine';
import { type BoneSpec, type IsoDay, type Item, parseBoneSpec } from '@ossuary/core/schema';
import bone from '../bone.json';

function parse(input: unknown): BoneSpec {
  const r = parseBoneSpec(input);
  if (!r.ok) throw new Error(`bone.json is not a valid bone spec: ${r.error.map((i) => `${i.path}: ${i.message}`).join('; ')}`);
  return r.value;
}

/** bone.json, parsed. Throws at module load if it is invalid. */
export const boneSpec: BoneSpec = parse(bone);

/** The local wall clock as the engine's `now`. */
export function nowFromClock(d: Date): Now {
  return {
    day: formatIsoDay({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }),
    minuteOfDay: d.getHours() * 60 + d.getMinutes(),
  };
}

/** One sample from samples.json: item values, with each date field written as { "daysAgo": n }. */
export type SampleRow = Record<string, unknown>;

const dateKeys = new Set(boneSpec.entity.fields.filter((f) => f.kind === 'date').map((f) => f.key));
const daysAgo = (v: unknown): number | undefined => {
  const n = typeof v === 'object' && v !== null ? (v as { daysAgo?: unknown }).daysAgo : undefined;
  return typeof n === 'number' && Number.isInteger(n) ? n : undefined;
};

/** The rows as items on `today`: each { daysAgo } date becomes that many days before today. */
export function datedSamples(rows: readonly SampleRow[], today: IsoDay): Item[] {
  return rows.map(
    (row) =>
      Object.fromEntries(
        Object.entries(row).map(([key, value]) => {
          const ago = dateKeys.has(key) ? daysAgo(value) : undefined;
          return [key, ago === undefined ? value : fromDayNumber(toDayNumber(today) - ago)];
        }),
      ) as Item,
  );
}

// samples.json next to bone.json is optional: an app without one starts empty.
const found = import.meta.glob<SampleRow[]>('../samples.json', { eager: true, import: 'default' });

/** The rows of samples.json, or none. */
export const sampleRows: readonly SampleRow[] = found['../samples.json'] ?? [];

/** The first-visit samples, dated from `today`. */
export const samples = (today: IsoDay): Item[] => datedSamples(sampleRows, today);
