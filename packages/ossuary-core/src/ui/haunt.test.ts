// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crossedIntoDead, readSeen, reducedMotion, seenKey, writeSeen } from './haunt';

function memory(initial: Record<string, string> = {}): Pick<Storage, 'getItem' | 'setItem'> & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

afterEach(() => vi.unstubAllGlobals());

describe('crossedIntoDead', () => {
  it('names the items last seen alive that are dead now', () => {
    expect(crossedIntoDead({ a: 'urgent', b: 'soon', c: 'fresh' }, { a: 'dead', b: 'dead', c: 'fresh' })).toEqual(['a', 'b']);
  });

  it('stays quiet for an item that was already dead, so a reload never replays it', () => {
    expect(crossedIntoDead({ a: 'dead' }, { a: 'dead' })).toEqual([]);
  });

  it('stays quiet for an item never seen before (a first visit, an import, a new dead item)', () => {
    expect(crossedIntoDead({}, { a: 'dead' })).toEqual([]);
  });

  it('only haunts on death: crossing into urgent or coming back to life plays nothing', () => {
    expect(crossedIntoDead({ a: 'soon', b: 'dead' }, { a: 'urgent', b: 'fresh' })).toEqual([]);
  });
});

describe('the seen memory', () => {
  it('round-trips per app under its own key', () => {
    const store = memory();
    writeSeen(store, 'spec-a', { x: 'urgent' });
    expect(store.data[seenKey('spec-a')]).toBe('{"x":"urgent"}');
    expect(readSeen(store, 'spec-a')).toEqual({ x: 'urgent' });
    expect(readSeen(store, 'spec-b')).toEqual({});
  });

  it('reads broken or foreign values as nothing seen, and drops unknown tones', () => {
    expect(readSeen(memory({ [seenKey('s')]: 'not json' }), 's')).toEqual({});
    expect(readSeen(memory({ [seenKey('s')]: '[1,2]' }), 's')).toEqual({});
    expect(readSeen(memory({ [seenKey('s')]: '{"a":"dead","b":"zombie","c":3}' }), 's')).toEqual({ a: 'dead' });
  });

  it('survives storage that throws (private mode, quota) and missing storage', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(readSeen(broken, 's')).toEqual({});
    expect(() => writeSeen(broken, 's', { a: 'dead' })).not.toThrow();
    expect(readSeen(undefined, 's')).toEqual({});
    expect(() => writeSeen(undefined, 's', {})).not.toThrow();
  });
});

describe('reducedMotion', () => {
  it('asks the media query', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' }));
    expect(reducedMotion()).toBe(true);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(reducedMotion()).toBe(false);
  });

  it('is false where matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(reducedMotion()).toBe(false);
  });
});
