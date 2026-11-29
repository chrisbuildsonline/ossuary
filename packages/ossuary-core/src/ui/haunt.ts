// The gutter trigger (DESIGN.md section 5): which cards just died. UI only; the engine stays pure and never knows.
// The list remembers the tone it last showed for each item, per app, so the death plays once per crossing, also for
// an item that died while the app was closed, and never again on a reload.
import type { Tone } from '../schema/stages';

/** The tone each item had when the list last showed it, by item id. */
export type Seen = Record<string, Tone>;
type Memory = Pick<Storage, 'getItem' | 'setItem'>;

const tones: readonly string[] = ['fresh', 'steady', 'soon', 'urgent', 'dead'];

export const seenKey = (specId: string): string => `ossuary:${specId}:seen`;

/** Ids that were last seen alive and are dead now. An id never seen before stays quiet. */
export function crossedIntoDead(before: Seen, after: Seen): string[] {
  return Object.keys(after).filter((id) => after[id] === 'dead' && before[id] !== undefined && before[id] !== 'dead');
}

/** The remembered tones; anything unreadable counts as nothing seen. */
export function readSeen(memory: Memory | undefined, specId: string): Seen {
  try {
    const raw: unknown = JSON.parse(memory?.getItem(seenKey(specId)) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter(([, t]) => typeof t === 'string' && tones.includes(t))) as Seen;
  } catch {
    return {};
  }
}

/** Saves the tones; a full or blocked storage only costs the next haunting. */
export function writeSeen(memory: Memory | undefined, specId: string, seen: Seen): void {
  try {
    memory?.setItem(seenKey(specId), JSON.stringify(seen));
  } catch {
    // Storage refused: the card still turns into a ghost, it just might not gutter next time.
  }
}

/** The device's localStorage, or nothing where it is blocked. */
export function deviceMemory(): Memory | undefined {
  try {
    return globalThis.localStorage ?? undefined;
  } catch {
    return undefined;
  }
}

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
