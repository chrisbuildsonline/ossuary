// @vitest-environment happy-dom
// Saved specs: the summon page writes one under ossuary:summoned:<id>, summoned.html reads it back through parseBoneSpec.
import { beforeEach, describe, expect, it } from 'vitest';
import { type BoneSpec, parseBoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { buildSpec } from './build-spec';
import { palettes, presets } from './presets';
import { type SpecStorage, loadSpec, saveSpec, savedKey } from './saved';

function specFor(name: string): BoneSpec {
  const p = presets[0];
  const r = buildSpec({ name, lifespans: p?.lifespans ?? [], motif: 'candle', palette: palettes[0]?.id ?? 'ember' });
  if (!r.spec) throw new Error(r.issues.join('; '));
  return r.spec;
}

function memory(): SpecStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const blocked: SpecStorage = {
  getItem() {
    throw new DOMException('blocked', 'SecurityError');
  },
  setItem() {
    throw new DOMException('blocked', 'SecurityError');
  },
};

beforeEach(() => localStorage.clear());

describe('savedKey', () => {
  it('is ossuary:summoned:<id>', () => {
    expect(savedKey('passport')).toBe('ossuary:summoned:passport');
  });
});

describe('saveSpec and loadSpec', () => {
  it('writes the spec under its key and reads the same spec back', () => {
    const storage = memory();
    const spec = specFor('Passport');
    expect(saveSpec(spec, storage)).toEqual({ kept: 'device', replaced: false });
    expect([...storage.data.keys()]).toEqual(['ossuary:summoned:passport']);
    const back = loadSpec(spec.id, storage);
    const parsed = parseBoneSpec(spec);
    expect(back).toEqual(parsed.ok ? parsed.value : undefined);
    expect(back?.name).toBe('Passport');
  });

  it('uses localStorage on the device by default', () => {
    const spec = specFor('Passport');
    saveSpec(spec);
    expect(localStorage.getItem('ossuary:summoned:passport')).not.toBeNull();
    expect(loadSpec('passport')?.id).toBe('passport');
  });

  it('says it replaced a spec saved under the same id, and keeps the other ids apart', () => {
    const storage = memory();
    saveSpec(specFor('Passport'), storage);
    saveSpec(specFor('Gym pass'), storage);
    const again = { ...specFor('Passport'), name: 'Passport, renamed' };
    expect(saveSpec(again, storage)).toEqual({ kept: 'device', replaced: true });
    expect(loadSpec('passport', storage)?.name).toBe('Passport, renamed');
    expect(loadSpec('gym-pass', storage)?.name).toBe('Gym pass');
  });

  it('gives nothing for a missing id', () => {
    expect(loadSpec('nothing-here', memory())).toBeUndefined();
  });

  it('gives nothing for text that is not JSON, or JSON that is not a bone spec', () => {
    const storage = memory();
    storage.setItem(savedKey('broken'), '{not json');
    storage.setItem(savedKey('empty'), '{}');
    storage.setItem(savedKey('number'), '42');
    storage.setItem(savedKey('null'), 'null');
    for (const id of ['broken', 'empty', 'number', 'null']) expect(loadSpec(id, storage), id).toBeUndefined();
  });

  it('gives nothing for a valid spec stored under another id, so ?app= cannot open a different app', () => {
    const storage = memory();
    storage.setItem(savedKey('other'), JSON.stringify(specFor('Passport')));
    expect(loadSpec('other', storage)).toBeUndefined();
  });

  it('keeps the spec in memory when storage is blocked, and says so', () => {
    const spec = specFor('Blocked one');
    expect(saveSpec(spec, blocked)).toEqual({ kept: 'memory', replaced: false });
    expect(loadSpec(spec.id, blocked)?.name).toBe('Blocked one');
  });

  it('keeps the spec in memory when there is no storage at all', () => {
    const spec = specFor('No storage');
    expect(saveSpec(spec, null).kept).toBe('memory');
    expect(loadSpec(spec.id, null)?.name).toBe('No storage');
  });

  it('keeps the spec in memory when a full storage refuses the write, and still finds it', () => {
    const full: SpecStorage = { getItem: () => null, setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } };
    const spec = specFor('Full one');
    expect(saveSpec(spec, full).kept).toBe('memory');
    expect(loadSpec(spec.id, full)?.name).toBe('Full one');
  });
});
