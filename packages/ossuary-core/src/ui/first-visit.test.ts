import { describe, expect, it } from 'vitest';
import { openStore } from '../store/repo';
import { aWidget, must, testDeps, widget } from '../testing/store-harness';
import { firstVisitKey, forgetSampleIds, readSampleIds, sampleIdsKey, seedFirstVisit } from './first-visit';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
};
const samples = [aWidget, { ...aWidget, name: 'Red widget', made: '2026-10-01' }];
const fresh = async () => must(await openStore(widget, testDeps()));

describe('seedFirstVisit', () => {
  it('adds the samples once, on the first visit to an empty store', async () => {
    const store = await fresh();
    const storage = memory();
    const ids = await seedFirstVisit({ specId: widget.id, store, samples, storage });
    expect(ids).toHaveLength(2);
    expect(must(await store.list()).map((i) => i.values.name).sort()).toEqual(['Blue widget', 'Red widget']);
    expect(storage.data.get(firstVisitKey(widget.id))).toBe('1');
    expect(await seedFirstVisit({ specId: widget.id, store, samples, storage })).toEqual([]);
    expect(must(await store.list())).toHaveLength(2);
  });

  it('never adds samples to a store that already has items, and remembers the visit', async () => {
    const store = await fresh();
    must(await store.create(aWidget));
    const storage = memory();
    expect(await seedFirstVisit({ specId: widget.id, store, samples, storage })).toEqual([]);
    expect(must(await store.list())).toHaveLength(1);
    expect(storage.data.get(firstVisitKey(widget.id))).toBe('1');
  });

  it('does not re-seed a store the user emptied', async () => {
    const store = await fresh();
    const storage = memory();
    const ids = await seedFirstVisit({ specId: widget.id, store, samples, storage });
    for (const id of ids) must(await store.remove(id));
    expect(await seedFirstVisit({ specId: widget.id, store, samples, storage })).toEqual([]);
    expect(must(await store.list())).toEqual([]);
  });

  it('does nothing without samples, and leaves the visit unmarked', async () => {
    const store = await fresh();
    const storage = memory();
    expect(await seedFirstVisit({ specId: widget.id, store, samples: [], storage })).toEqual([]);
    expect(storage.data.size).toBe(0);
  });

  it('skips a sample that does not fit the spec and keeps the rest', async () => {
    const store = await fresh();
    const ids = await seedFirstVisit({ specId: widget.id, store, samples: [{ name: '' }, aWidget], storage: memory() });
    expect(ids).toHaveLength(1);
  });

  it('adds nothing when storage is unavailable, so samples never repeat', async () => {
    const store = await fresh();
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(await seedFirstVisit({ specId: widget.id, store, samples, storage: broken })).toEqual([]);
    expect(must(await store.list())).toEqual([]);
  });
});


describe('remembered sample ids', () => {
  it('writes the ids of the samples it added under the spec id', async () => {
    const store = await fresh();
    const storage = memory();
    const ids = await seedFirstVisit({ specId: widget.id, store, samples, storage });
    expect(sampleIdsKey(widget.id)).toBe(`ossuary:${widget.id}:samples`);
    expect(storage.data.get(sampleIdsKey(widget.id))).toBe(JSON.stringify(ids));
    expect(readSampleIds(widget.id, storage)).toEqual(ids);
  });

  it('keeps them across a later visit, which adds nothing', async () => {
    const store = await fresh();
    const storage = memory();
    const ids = await seedFirstVisit({ specId: widget.id, store, samples, storage });
    expect(await seedFirstVisit({ specId: widget.id, store, samples, storage })).toEqual([]);
    expect(readSampleIds(widget.id, storage)).toEqual(ids);
  });

  it('writes nothing when no sample was added', async () => {
    const store = await fresh();
    must(await store.create(aWidget));
    const storage = memory();
    await seedFirstVisit({ specId: widget.id, store, samples, storage });
    expect(storage.data.has(sampleIdsKey(widget.id))).toBe(false);
    expect(readSampleIds(widget.id, storage)).toEqual([]);
  });

  it('forgets them', async () => {
    const storage = memory();
    storage.setItem(sampleIdsKey('a'), '["x","y"]');
    storage.setItem(sampleIdsKey('b'), '["z"]');
    forgetSampleIds('a', storage);
    expect(readSampleIds('a', storage)).toEqual([]);
    expect(readSampleIds('b', storage)).toEqual(['z']);
  });

  it('reads a missing, unreadable or wrong-shape value as none, and never throws', () => {
    const storage = memory();
    expect(readSampleIds('a', storage)).toEqual([]);
    for (const bad of ['not json', '{"a":1}', '[1,2]', '["a",2]', 'null']) {
      storage.setItem(sampleIdsKey('a'), bad);
      expect(readSampleIds('a', storage)).toEqual([]);
    }
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(readSampleIds('a', broken)).toEqual([]);
    expect(() => forgetSampleIds('a', broken)).not.toThrow();
  });
});
