// What an app remembers about its alerts, per spec id: whether the user opted in, when it last checked,
// and which crossings it has already shown. One JSON value in localStorage.
import type { Now } from '../engine/evaluate';
import type { StageCrossing } from './crossings';

/** [item id, lifespan id, stage id, expiry day]. The expiry day lets a moved date announce again. */
export type AnnouncedKey = [string, string, string, string];

export interface AlertsMemory {
  v: 1;
  on: boolean;
  /** The clock reading of the last check that finished. */
  checked?: Now;
  announced: AnnouncedKey[];
}

type MemoryStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const alertsKey = (specId: string): string => `ossuary:${specId}:alerts`;

export const emptyMemory = (): AlertsMemory => ({ v: 1, on: false, announced: [] });

const isKey = (x: unknown): x is AnnouncedKey => Array.isArray(x) && x.length === 4 && x.every((p) => typeof p === 'string');

function isNow(x: unknown): x is Now {
  if (typeof x !== 'object' || x === null) return false;
  const { day, minuteOfDay } = x as Record<string, unknown>;
  return typeof day === 'string' && (minuteOfDay === undefined || typeof minuteOfDay === 'number');
}

/** The saved memory, or the empty one when it is missing, unreadable, the wrong shape or storage throws. */
export function readMemory(storage: MemoryStorage, specId: string): AlertsMemory {
  try {
    const text = storage.getItem(alertsKey(specId));
    if (text === null) return emptyMemory();
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return emptyMemory();
    const { v, on, checked, announced } = raw as Record<string, unknown>;
    if (v !== 1 || typeof on !== 'boolean' || !Array.isArray(announced) || !announced.every(isKey)) return emptyMemory();
    if (checked !== undefined && !isNow(checked)) return emptyMemory();
    return { v: 1, on, ...(checked ? { checked } : {}), announced: announced as AnnouncedKey[] };
  } catch {
    return emptyMemory();
  }
}

/** Saves the memory. False when storage refuses. */
export function writeMemory(storage: MemoryStorage, specId: string, memory: AlertsMemory): boolean {
  try {
    storage.setItem(alertsKey(specId), JSON.stringify(memory));
    return true;
  } catch {
    return false;
  }
}

export const crossingKey = (c: StageCrossing): AnnouncedKey => [c.itemId, c.lifespanId, c.stage.id, c.expiresAt];

export function hasAnnounced(memory: AlertsMemory, c: StageCrossing): boolean {
  const key = crossingKey(c);
  return memory.announced.some((k) => k.every((part, i) => part === key[i]));
}

/** Keeps only the entries whose item still exists, so the list never outgrows the item list. */
export const pruneAnnounced = (announced: readonly AnnouncedKey[], liveIds: ReadonlySet<string>): AnnouncedKey[] =>
  announced.filter(([itemId]) => liveIds.has(itemId));
