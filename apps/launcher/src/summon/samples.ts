// The first-visit samples of a summoned app: one item with plenty of time, one that ends soon and one that is already dead, so
// the decay shows at once. Pure: the day is passed in, and the engine does the counting.
import { evaluate, fromDayNumber, toDayNumber } from '../../../../packages/ossuary-core/src/engine/index.ts';
import type { BoneSpec, IsoDay, Item } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { PLACE_KEY } from './build-spec';
import { fillItem } from './item-fill';

/** How far past the end the dead sample is, so it reads "3 days ago". */
const DAYS_PAST = 3;
/** The schema's limit for a text. */
const MAX_TEXT = 80;
/** How many days either side of the first guess a start day is tried. A month or a year is not a fixed number of days. */
const REACH = 40;

/**
 * The names of the three samples, from the app's name: "My passport", "Spare passport", "Old passport". The first letter is
 * lowered so the name reads inside a phrase, unless the second letter is a capital too ("TV", "iPhone" stays as typed).
 */
export function sampleNames(name: string): [string, string, string] {
  const trimmed = name.trim();
  const noun = /^\p{Lu}\p{Lu}/u.test(trimmed) ? trimmed : trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  return ['My', 'Spare', 'Old'].map((lead) => `${lead} ${noun}`.slice(0, MAX_TEXT).trimEnd()) as [string, string, string];
}

/** The days the first lifespan has left for an item started on `start`, or undefined when the engine cannot count it. */
function daysLeft(spec: BoneSpec, start: IsoDay, today: IsoDay): number | undefined {
  const r = evaluate(spec, fillItem(spec, start), { day: today, minuteOfDay: 0 });
  return r.ok ? r.value.lifespans[0]?.remaining.days : undefined;
}

/**
 * The start day nearest to `left` days left on `today` for which `fits` holds. Stepping a start day by one moves the end by one
 * day only for a fixed length, so a month or a year can skip a value: the search widens outward from the first guess.
 */
function startFor(spec: BoneSpec, today: IsoDay, full: number, left: number, fits: (days: number) => boolean): IsoDay {
  const guess = toDayNumber(today) - (full - left);
  for (let step = 0; step <= REACH; step += 1) {
    for (const start of step === 0 ? [guess] : [guess - step, guess + step]) {
      const got = daysLeft(spec, fromDayNumber(start), today);
      if (got !== undefined && fits(got)) return fromDayNumber(start);
    }
  }
  return fromDayNumber(guess);
}

/** Three sample items for `spec` on `today`: plenty of time, ending soon and dead, judged by the first lifespan. */
export function buildSamples(spec: BoneSpec, today: IsoDay): Item[] {
  const stages = spec.lifespans[0]?.stages ?? [];
  // The stage before dead is the one about to end: it begins at its threshold, so half of it is well inside it.
  const nearEnd = stages[stages.length - 2]?.enterAtDays ?? 1;
  const soon = Math.max(1, Math.floor(nearEnd / 2));
  const full = daysLeft(spec, today, today) ?? 1;
  const starts = [
    today,
    startFor(spec, today, full, soon, (days) => days >= 0 && days <= nearEnd),
    startFor(spec, today, full, -DAYS_PAST, (days) => days < 0),
  ];
  const names = sampleNames(spec.name);
  // With a "place" field (from "Where is it kept") the samples take its options in turn, so the cards show where each is kept.
  const place = spec.entity.fields.find((f) => f.key === PLACE_KEY);
  const options = place?.kind === 'enum' ? place.options : [];
  return starts.map((start, i) => {
    const item = fillItem(spec, start, names[i]);
    const option = options[i % Math.max(options.length, 1)];
    return option ? { ...item, [PLACE_KEY]: option.value } : item;
  });
}
