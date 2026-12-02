import { describe, expect, it } from 'vitest';
import type { StageCrossing } from './crossings';
import { type AlertsMemory, alertsKey, crossingKey, emptyMemory, hasAnnounced, pruneAnnounced, readMemory, writeMemory } from './memory';

const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
};

const crossing = (over: Partial<StageCrossing> = {}): StageCrossing => ({
  itemId: 'w1',
  title: 'Blue widget',
  lifespanId: 'main',
  lifespanLabel: 'Use by',
  stage: { id: 'soon', label: 'Soon', tone: 'soon', index: 1 },
  from: { id: 'ok', label: 'Fresh', tone: 'fresh', index: 0 },
  expiresAt: '2026-11-18',
  remainingDays: 7,
  dead: false,
  ...over,
});

describe('alerts memory', () => {
  it('lives in one key per spec id, next to the other ossuary keys', () => {
    expect(alertsKey('widget-tracker')).toBe('ossuary:widget-tracker:alerts');
  });

  it('starts off, with nothing announced and no last check', () => {
    expect(emptyMemory()).toEqual({ v: 1, on: false, announced: [] });
    expect(readMemory(memoryStorage(), 'a')).toEqual(emptyMemory());
  });

  it('round trips what it wrote, under the spec id', () => {
    const storage = memoryStorage();
    const mem: AlertsMemory = { v: 1, on: true, checked: { day: '2026-11-10', minuteOfDay: 610 }, announced: [['w1', 'main', 'soon', '2026-11-18']] };
    expect(writeMemory(storage, 'a', mem)).toBe(true);
    expect(storage.data.has('ossuary:a:alerts')).toBe(true);
    expect(readMemory(storage, 'a')).toEqual(mem);
    expect(readMemory(storage, 'b')).toEqual(emptyMemory());
  });

  it.each([
    ['not JSON', '{nope'],
    ['null', 'null'],
    ['an array', '[]'],
    ['another version', JSON.stringify({ v: 2, on: true, announced: [] })],
    ['on that is not a boolean', JSON.stringify({ v: 1, on: 'yes', announced: [] })],
    ['announced that is not a list', JSON.stringify({ v: 1, on: true, announced: 'x' })],
    ['an entry that is too short', JSON.stringify({ v: 1, on: true, announced: [['w1', 'main', 'soon']] })],
    ['an entry that holds a number', JSON.stringify({ v: 1, on: true, announced: [['w1', 'main', 'soon', 5]] })],
    ['a last check with no day', JSON.stringify({ v: 1, on: true, checked: {}, announced: [] })],
    ['a last check with a bad minute', JSON.stringify({ v: 1, on: true, checked: { day: '2026-11-10', minuteOfDay: 'x' }, announced: [] })],
  ])('reads %s as off with nothing announced', (_, text) => {
    const storage = memoryStorage();
    storage.setItem('ossuary:a:alerts', text);
    expect(readMemory(storage, 'a')).toEqual(emptyMemory());
  });

  it('does not throw when storage does', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readMemory(broken, 'a')).toEqual(emptyMemory());
    expect(writeMemory(broken, 'a', emptyMemory())).toBe(false);
  });

  it('keys a crossing by item, lifespan, stage and expiry day, so a moved date can be announced again', () => {
    expect(crossingKey(crossing())).toEqual(['w1', 'main', 'soon', '2026-11-18']);
    const mem: AlertsMemory = { ...emptyMemory(), announced: [crossingKey(crossing())] };
    expect(hasAnnounced(mem, crossing())).toBe(true);
    expect(hasAnnounced(mem, crossing({ expiresAt: '2026-12-01' }))).toBe(false);
    expect(hasAnnounced(mem, crossing({ stage: { id: 'urgent', label: 'Urgent', tone: 'urgent', index: 2 } }))).toBe(false);
    expect(hasAnnounced(mem, crossing({ itemId: 'w2' }))).toBe(false);
  });

  it('drops announced entries of items that are gone', () => {
    const kept = crossingKey(crossing());
    const gone = crossingKey(crossing({ itemId: 'w9' }));
    expect(pruneAnnounced([kept, gone], new Set(['w1']))).toEqual([kept]);
    expect(pruneAnnounced([kept, gone], new Set())).toEqual([]);
  });
});
