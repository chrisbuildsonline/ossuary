// Saved specs: the summon page writes the spec it raised under ossuary:summoned:<id>, and summoned.html reads it back.
// The value is validated with parseBoneSpec on every read, so a stale or edited entry never reaches the app.
// Storage that is blocked or full costs only the next visit: the spec is then held in memory for this page.
import { type BoneSpec, parseBoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';

export type SpecStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface SaveResult {
  /** Where the spec ended up: on the device (localStorage) or only in memory for this page. */
  kept: 'device' | 'memory';
  /** True when a spec was already saved under this id and has been replaced. */
  replaced: boolean;
}

export const savedKey = (id: string): string => `ossuary:summoned:${id}`;

/** The specs that could not be written to storage, by id. */
const held = new Map<string, BoneSpec>();

/** The device's localStorage, or nothing where it is blocked. */
function deviceStorage(): SpecStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function read(storage: SpecStorage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Saves a spec that already passed validation. `null` storage means none at all. */
export function saveSpec(spec: BoneSpec, storage: SpecStorage | null = deviceStorage()): SaveResult {
  const key = savedKey(spec.id);
  const replaced = read(storage, key) !== null || held.has(spec.id);
  try {
    if (!storage) throw new Error('no storage');
    storage.setItem(key, JSON.stringify(spec));
    held.delete(spec.id);
    return { kept: 'device', replaced };
  } catch {
    held.set(spec.id, spec);
    return { kept: 'memory', replaced };
  }
}

/** The valid spec saved under this id, or nothing when it is missing, unreadable, invalid or saved for another id. */
export function loadSpec(id: string, storage: SpecStorage | null = deviceStorage()): BoneSpec | undefined {
  const text = read(storage, savedKey(id));
  if (text === null) return held.get(id);
  try {
    const parsed = parseBoneSpec(JSON.parse(text));
    return parsed.ok && parsed.value.id === id ? parsed.value : undefined;
  } catch {
    return undefined;
  }
}
