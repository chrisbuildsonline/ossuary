// Stage crossings: which items entered a stage with a threshold, or died, between two moments.
// Pure: time enters only through `since` and `now`, so the same inputs give the same answer in every time zone.
import { type Now, evaluate } from '../engine/evaluate';
import type { StageRef } from '../engine/stage';
import type { BoneSpec } from '../schema/bone-spec';
import type { IsoDay } from '../schema/issues';
import type { Item } from '../schema/item';
import { showsLabel } from './end-text';

/** One stored record: its id and its field values. */
export interface AlertItem {
  id: string;
  values: Item;
}

/** One spec for every item, or a function that finds the spec of each item (undefined skips it). */
export type SpecSource = BoneSpec | ((item: AlertItem) => BoneSpec | undefined);

export interface StageCrossing {
  itemId: string;
  title: string;
  lifespanId: string;
  lifespanLabel: string;
  /** The stage it is in now. */
  stage: StageRef;
  /** The stage it was in at `since`. */
  from: StageRef;
  expiresAt: IsoDay;
  remainingDays: number;
  /** True when `stage` is the dead stage. */
  dead: boolean;
  /** The lifespan's own word for its end ("Due"), when the spec sets one. */
  endWord?: string;
  /** True when the lifespan label is left out of the wording because it adds nothing (see `showsLabel`). */
  hideLabel?: boolean;
}

/** Crossings between `since` and `now`, in item order and then lifespan order. Items that do not evaluate are skipped. */
export function stageCrossings(source: SpecSource, items: readonly AlertItem[], since: Now, now: Now): StageCrossing[] {
  const crossings: StageCrossing[] = [];
  for (const item of items) {
    const spec = typeof source === 'function' ? source(item) : source;
    if (!spec) continue;
    const before = evaluate(spec, item.values, since);
    const after = evaluate(spec, item.values, now);
    if (!before.ok || !after.ok) continue;
    const title = String(item.values[spec.entity.titleField] ?? '');
    after.value.lifespans.forEach((life, i) => {
      const from = before.value.lifespans[i]?.stage;
      if (!from || life.stage.index <= from.index) return;
      crossings.push(buildCrossing(spec, item.id, title, i, life, from));
    });
  }
  return crossings;
}

type EvaluatedLifespan = Extract<ReturnType<typeof evaluate>, { ok: true }>['value']['lifespans'][number];

function buildCrossing(spec: BoneSpec, itemId: string, title: string, index: number, life: EvaluatedLifespan, from: StageRef): StageCrossing {
  const endWord = spec.lifespans[index]?.endWord;
  const hideLabel = !showsLabel({ label: life.label, lifespanCount: spec.lifespans.length, endWord, title, appName: spec.name });
  return {
    itemId,
    title,
    lifespanId: life.lifespanId,
    lifespanLabel: life.label,
    stage: life.stage,
    from,
    expiresAt: life.expiresAt,
    remainingDays: life.remaining.days,
    dead: life.stage.tone === 'dead',
    ...(endWord !== undefined ? { endWord } : {}),
    ...(hideLabel ? { hideLabel } : {}),
  };
}

/**
 * The lifespan to show first at `now`: among those not yet dead, the one with the fewest days left; with none alive, the one
 * that died most recently. Ties go to item order, then lifespan order. Items that do not evaluate are skipped.
 * The result has the shape of a crossing, with `from` equal to `stage`.
 */
export function mostUrgent(source: SpecSource, items: readonly AlertItem[], now: Now): StageCrossing | undefined {
  let live: StageCrossing | undefined;
  let dead: StageCrossing | undefined;
  for (const item of items) {
    const spec = typeof source === 'function' ? source(item) : source;
    if (!spec) continue;
    const at = evaluate(spec, item.values, now);
    if (!at.ok) continue;
    const title = String(item.values[spec.entity.titleField] ?? '');
    for (const [i, life] of at.value.lifespans.entries()) {
      const c = buildCrossing(spec, item.id, title, i, life, life.stage);
      if (c.dead) {
        if (!dead || c.remainingDays > dead.remainingDays) dead = c;
      } else if (!live || c.remainingDays < live.remainingDays) live = c;
    }
  }
  return live ?? dead;
}

const MINUTE = 60_000;
const SLACK = 1000;

/**
 * Milliseconds to wait before the next check. A stage is chosen from whole days left, so it can only change at local
 * midnight: wait for that (plus a second of slack), but never longer than `capMs` and never less than a second.
 * Without a known minute of day the answer is the cap.
 */
export function nextCheckDelayMs(now: Now, capMs: number): number {
  if (now.minuteOfDay === undefined) return capMs;
  const toMidnight = (1440 - now.minuteOfDay) * MINUTE + SLACK;
  return Math.min(capMs, Math.max(SLACK, toMidnight));
}
