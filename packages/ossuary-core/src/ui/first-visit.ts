// First visit: an app's sample items are added once to an empty store, so the decay shows on first load.
import type { Store } from '../store/repo';

type VisitStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const firstVisitKey = (specId: string): string => `ossuary:${specId}:visited`;
export const sampleIdsKey = (specId: string): string => `ossuary:${specId}:samples`;

/** The ids of the samples this device was given and may still hold. Missing, unreadable or odd values read as none. */
export function readSampleIds(specId: string, storage: VisitStorage = globalThis.localStorage): string[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(sampleIdsKey(specId)) ?? 'null');
    return Array.isArray(value) && value.every((id) => typeof id === 'string') ? (value as string[]) : [];
  } catch {
    return [];
  }
}

/** Forgets the remembered sample ids (the samples are gone). Never throws. */
export function forgetSampleIds(specId: string, storage: VisitStorage = globalThis.localStorage): void {
  try {
    storage.setItem(sampleIdsKey(specId), '[]');
  } catch {
    // Nothing to do: a value that cannot be written cannot have been read either.
  }
}

export interface FirstVisit {
  specId: string;
  store: Pick<Store, 'list' | 'create'>;
  samples: readonly unknown[];
  storage?: VisitStorage;
}

/** Returns the ids of the samples it added: none unless this is the first visit and the store is empty. */
export async function seedFirstVisit({ specId, store, samples, storage = globalThis.localStorage }: FirstVisit): Promise<string[]> {
  if (samples.length === 0) return [];
  const key = firstVisitKey(specId);
  try {
    if (storage.getItem(key) !== null) return [];
    storage.setItem(key, '1');
  } catch {
    // Without storage the visit cannot be remembered, so samples would come back every time: add none.
    return [];
  }
  const existing = await store.list();
  if (!existing.ok || existing.value.length > 0) return [];
  const ids: string[] = [];
  for (const values of samples) {
    const r = await store.create(values);
    if (r.ok) ids.push(r.value.id);
  }
  if (ids.length > 0) {
    try {
      storage.setItem(sampleIdsKey(specId), JSON.stringify(ids));
    } catch {
      // The note then shows on this visit only.
    }
  }
  return ids;
}
