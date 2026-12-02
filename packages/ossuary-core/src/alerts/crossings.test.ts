import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fromDayNumber, toDayNumber } from '../engine/iso-day';
import type { Now } from '../engine/evaluate';
import { gizmo, widget } from '../testing/ui-fixtures';
import { type AlertItem, mostUrgent, nextCheckDelayMs, stageCrossings } from './crossings';

// Widget: made 2026-11-04, kept cold, so it ends 2026-11-18.
// Stages: Fresh above 7 days left, Soon at 7 (from 11-11), Urgent at 2 (from 11-16), Gone after the end day (from 11-19).
const day = (d: string): Now => ({ day: `2026-11-${d}` });
const blue: AlertItem = { id: 'w1', values: { name: 'Blue widget', place: 'cold', made: '2026-11-04' } };

describe('stageCrossings', () => {
  it('reports the stage an item entered, with what the notification needs', () => {
    const [c, ...rest] = stageCrossings(widget, [blue], day('10'), day('11'));
    expect(rest).toEqual([]);
    expect(c).toMatchObject({
      itemId: 'w1',
      title: 'Blue widget',
      lifespanId: 'main',
      lifespanLabel: 'Use by',
      expiresAt: '2026-11-18',
      remainingDays: 7,
      dead: false,
    });
    expect(c?.stage).toMatchObject({ id: 'soon', label: 'Soon', tone: 'soon', index: 1 });
    expect(c?.from).toMatchObject({ id: 'ok', index: 0 });
  });

  it('reports each threshold on the way down, and death', () => {
    const at = (a: string, b: string) => stageCrossings(widget, [blue], day(a), day(b)).map((c) => c.stage.id);
    expect(at('10', '11')).toEqual(['soon']);
    expect(at('15', '16')).toEqual(['urgent']);
    expect(at('18', '19')).toEqual(['gone']);
    const dead = stageCrossings(widget, [blue], day('18'), day('19'))[0];
    expect(dead).toMatchObject({ dead: true, remainingDays: -1 });
  });

  it('reports one crossing, for the stage it is in now, when several were passed', () => {
    const at = (a: string, b: string) => stageCrossings(widget, [blue], day(a), day(b)).map((c) => [c.stage.id, c.from.id]);
    expect(at('10', '16')).toEqual([['urgent', 'ok']]);
    expect(at('01', '30')).toEqual([['gone', 'ok']]);
    expect(at('12', '19')).toEqual([['gone', 'soon']]);
  });

  it('reports nothing when the stage is the same, time goes backwards, or the item is still in its first stage', () => {
    const at = (a: string, b: string) => stageCrossings(widget, [blue], day(a), day(b));
    expect(at('11', '15')).toEqual([]);
    expect(at('19', '25')).toEqual([]);
    expect(at('16', '10')).toEqual([]);
    expect(at('11', '11')).toEqual([]);
    expect(at('05', '10')).toEqual([]);
  });

  it('skips an item that does not evaluate and keeps the rest', () => {
    const items: AlertItem[] = [
      { id: 'bad1', values: { name: '', place: 'cold', made: '2026-11-04' } },
      { id: 'bad2', values: { name: 'No date', place: 'cold' } },
      { id: 'bad3', values: { name: 'Bad day', place: 'cold', made: '2026-02-31' } },
      blue,
    ];
    expect(stageCrossings(widget, items, day('10'), day('11')).map((c) => c.itemId)).toEqual(['w1']);
  });

  it('returns nothing, and does not throw, for a time that is not a real day', () => {
    expect(stageCrossings(widget, [blue], { day: 'not-a-day' }, day('11'))).toEqual([]);
    expect(stageCrossings(widget, [blue], day('10'), { day: '2026-13-01' })).toEqual([]);
    expect(stageCrossings(widget, [blue], day('10'), { day: '2026-11-11', minuteOfDay: 5000 })).toEqual([]);
  });

  it('asks a function for the spec of each item, and skips an item it has none for', () => {
    const items: AlertItem[] = [blue, { id: 'w2', values: { name: 'Red widget', place: 'cold', made: '2026-11-04' } }];
    const asked: string[] = [];
    const found = stageCrossings(
      (item) => {
        asked.push(item.id);
        return item.id === 'w2' ? undefined : widget;
      },
      items,
      day('10'),
      day('11'),
    );
    expect(asked.sort()).toEqual(['w1', 'w2']);
    expect(found.map((c) => c.itemId)).toEqual(['w1']);
  });

  it('keeps item order, then lifespan order, and reports each lifespan on its own', () => {
    // Gizmo: bought 2026-10-17. The return window ends 2026-11-16 (Last days from 11-13). The cover runs to 2028.
    const g = (id: string, bought: string): AlertItem => ({ id, values: { name: id, bought } });
    const items = [g('g1', '2026-10-17'), g('g2', '2026-10-16')];
    const out = stageCrossings(gizmo, items, day('10'), day('14'));
    expect(out.map((c) => [c.itemId, c.lifespanId, c.stage.id])).toEqual([
      ['g1', 'return_window', 'last'],
      ['g2', 'return_window', 'last'],
    ]);
    const later = stageCrossings(gizmo, [g('g1', '2026-10-17')], day('10'), { day: '2028-09-20' });
    expect(later.map((c) => [c.lifespanId, c.stage.id, c.dead])).toEqual([
      ['return_window', 'closed', true],
      ['cover', 'ending', false],
    ]);
  });

  it('reads the same in every time zone, because it never touches a Date', () => {
    const run = () => stageCrossings(widget, [blue], day('10'), { day: '2026-11-11', minuteOfDay: 0 }).map((c) => c.stage.id);
    expect(run()).toEqual(['soon']);
    expect(run()).toEqual(run());
  });

  describe('properties', () => {
    const base = toDayNumber('2026-10-01');
    const at = (n: number): Now => ({ day: fromDayNumber(base + n) });
    const offsets = fc.tuple(fc.integer({ min: 0, max: 90 }), fc.integer({ min: 0, max: 90 }), fc.integer({ min: 0, max: 90 })).map((t) => t.sort((a, b) => a - b) as [number, number, number]);
    const made = fc.integer({ min: 0, max: 60 }).map((n) => fromDayNumber(base + n));

    it('only ever reports a higher stage than the one before', () => {
      fc.assert(
        fc.property(offsets, made, ([a, , c], bought) => {
          const items: AlertItem[] = [{ id: 'x', values: { name: 'X', place: 'cold', made: bought } }];
          for (const x of stageCrossings(widget, items, at(a), at(c))) {
            expect(x.stage.index).toBeGreaterThan(x.from.index);
            expect(x.dead).toBe(x.stage.tone === 'dead');
          }
          expect(stageCrossings(widget, items, at(c), at(a))).toEqual([]);
        }),
      );
    });

    it('never loses a crossing when the span is split in two', () => {
      fc.assert(
        fc.property(offsets, made, ([a, b, c], bought) => {
          const items: AlertItem[] = [{ id: 'x', values: { name: 'X', place: 'cold', made: bought } }];
          const ab = stageCrossings(widget, items, at(a), at(b));
          const bc = stageCrossings(widget, items, at(b), at(c));
          const ac = stageCrossings(widget, items, at(a), at(c));
          if (ab.length > 0 || bc.length > 0) expect(ac).toHaveLength(1);
          if (bc[0]) expect(ac[0]?.stage.id).toBe(bc[0].stage.id);
          if (ac.length === 0) expect([ab, bc]).toEqual([[], []]);
        }),
      );
    });
  });
});

describe('nextCheckDelayMs', () => {
  const MIN = 60_000;
  const cap = 30 * MIN;

  it('waits for local midnight, plus one second, when that is sooner than the cap', () => {
    expect(nextCheckDelayMs({ day: '2026-11-10', minuteOfDay: 1439 }, cap)).toBe(MIN + 1000);
    expect(nextCheckDelayMs({ day: '2026-11-10', minuteOfDay: 1425 }, cap)).toBe(15 * MIN + 1000);
  });

  it('never waits longer than the cap', () => {
    expect(nextCheckDelayMs({ day: '2026-11-10', minuteOfDay: 600 }, cap)).toBe(cap);
    expect(nextCheckDelayMs({ day: '2026-11-10', minuteOfDay: 0 }, cap)).toBe(cap);
    expect(nextCheckDelayMs({ day: '2026-11-10', minuteOfDay: 1000 }, 5 * MIN)).toBe(5 * MIN);
  });

  it('returns the cap when the minute of day is not known', () => {
    expect(nextCheckDelayMs({ day: '2026-11-10' }, cap)).toBe(cap);
  });

  it('is at least one second unless the cap is smaller', () => {
    expect(nextCheckDelayMs({ day: '2026-11-10', minuteOfDay: 1440 }, cap)).toBe(1000);
    expect(nextCheckDelayMs({ day: '2026-11-10', minuteOfDay: 1439 }, 500)).toBe(500);
  });

  it('stays inside its bounds for any minute and cap', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1439 }), fc.integer({ min: 1, max: 4 * 60 * MIN }), (minuteOfDay, capMs) => {
        const ms = nextCheckDelayMs({ day: '2026-11-10', minuteOfDay }, capMs);
        expect(ms).toBeLessThanOrEqual(capMs);
        expect(ms).toBeGreaterThanOrEqual(Math.min(1000, capMs));
      }),
    );
  });
});


describe('stageCrossings: end word and repeated label', () => {
  const first = widget.lifespans[0] as (typeof widget.lifespans)[number];
  const withWord = { ...widget, lifespans: [{ ...first, endWord: 'Due' }] };
  const one = (spec: typeof widget, item: AlertItem = blue) => stageCrossings(spec, [item], day('10'), day('11'))[0];

  it('keeps the old shape when the spec has no end word and the label repeats nothing', () => {
    const c = one(widget);
    expect(c).toBeDefined();
    expect(c).not.toHaveProperty('endWord');
    expect(c).not.toHaveProperty('hideLabel');
  });

  it('carries the end word, and hides the label of a one-lifespan spec that sets one', () => {
    expect(one(withWord)).toMatchObject({ endWord: 'Due', hideLabel: true });
  });

  it('hides a label that repeats the item title', () => {
    const item: AlertItem = { id: 'w9', values: { name: 'Spare use by', place: 'cold', made: '2026-11-04' } };
    const c = one(widget, item);
    expect(c).toMatchObject({ hideLabel: true });
    expect(c).not.toHaveProperty('endWord');
  });

  it('never hides the label when the spec has two lifespans', () => {
    const two = { ...gizmo, lifespans: gizmo.lifespans.map((l) => ({ ...l, endWord: 'Due' })) };
    const item: AlertItem = { id: 'g1', values: { name: 'g1', bought: '2026-10-17' } };
    const found = stageCrossings(two, [item], day('10'), day('14'));
    expect(found.length).toBeGreaterThan(0);
    for (const c of found) {
      expect(c).toHaveProperty('endWord', 'Due');
      expect(c).not.toHaveProperty('hideLabel');
    }
  });
});

describe('mostUrgent', () => {
  const old: AlertItem = { id: 'w0', values: { name: 'Old widget', place: 'cold', made: '2026-11-01' } }; // ends 2026-11-15
  const first = widget.lifespans[0] as (typeof widget.lifespans)[number];

  it('picks the live item with the fewest days left', () => {
    expect(mostUrgent(widget, [blue, old], day('10'))).toMatchObject({ itemId: 'w0', remainingDays: 5, dead: false });
    expect(mostUrgent(widget, [old, blue], day('10'))?.itemId).toBe('w0');
  });

  it('ignores a dead item while a live one exists', () => {
    const c = mostUrgent(widget, [old, blue], day('17'));
    expect(c).toMatchObject({ itemId: 'w1', remainingDays: 1, dead: false });
  });

  it('breaks a tie by item order', () => {
    const twin: AlertItem = { id: 'w3', values: { name: 'Twin', place: 'cold', made: '2026-11-04' } };
    expect(mostUrgent(widget, [blue, twin], day('10'))?.itemId).toBe('w1');
    expect(mostUrgent(widget, [twin, blue], day('10'))?.itemId).toBe('w3');
  });

  it('takes the most recently dead one when all are dead', () => {
    const c = mostUrgent(widget, [old, blue], day('30'));
    expect(c).toMatchObject({ itemId: 'w1', remainingDays: -12, dead: true });
    expect(c?.from).toEqual(c?.stage);
  });

  it('gives the first stage too, since the item is only the most urgent, not newly crossed', () => {
    expect(mostUrgent(widget, [blue], day('05'))).toMatchObject({ itemId: 'w1', stage: { id: 'ok' } });
  });

  it('gives undefined for no items, items that do not evaluate, or a bad time', () => {
    expect(mostUrgent(widget, [], day('10'))).toBeUndefined();
    expect(mostUrgent(widget, [{ id: 'bad', values: { name: '', place: 'cold', made: '2026-11-04' } }], day('10'))).toBeUndefined();
    expect(mostUrgent(widget, [blue], { day: 'nope' })).toBeUndefined();
  });

  it('asks a function for the spec of each item and skips the ones it has none for', () => {
    const c = mostUrgent((item) => (item.id === 'w0' ? undefined : widget), [old, blue], day('10'));
    expect(c?.itemId).toBe('w1');
  });

  it('compares lifespans across a spec with two', () => {
    const item: AlertItem = { id: 'g1', values: { name: 'g1', bought: '2026-10-17' } };
    expect(mostUrgent(gizmo, [item], day('10'))).toMatchObject({ lifespanId: 'return_window', remainingDays: 6 });
  });

  it('carries the end word and the hidden label like a crossing does', () => {
    const withWord = { ...widget, lifespans: [{ ...first, endWord: 'Due' }] };
    expect(mostUrgent(withWord, [blue], day('10'))).toMatchObject({ endWord: 'Due', hideLabel: true });
    const plain = mostUrgent(widget, [blue], day('10'));
    expect(plain).not.toHaveProperty('endWord');
    expect(plain).not.toHaveProperty('hideLabel');
  });
});
