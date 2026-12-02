// The address between the launcher's name box and the summon page (summon-an-app, requirement 27).
// Pure: it reads no window, clock or storage, so the launcher and the summon page share it and a test can run it anywhere.

/** The longest name the launcher sends and the summon page takes from the address. */
export const NAME_MAX = 60;

/** Control characters out, trimmed, and cut to NAME_MAX whole characters (a cut never splits a character or leaves a space at the end). */
export function cleanName(raw: string): string {
  // Control characters and lone surrogates (which cannot be put in an address) are dropped.
  const plain = raw.replace(/[\u0000-\u001f\u007f-\u009f]|\p{Surrogate}/gu, '').trim();
  return Array.from(plain).slice(0, NAME_MAX).join('').trim();
}

/** Where "Raise it" on the launcher goes: the plain summon page for a blank name, otherwise the page with the name. */
export function summonUrl(name: string): string {
  const clean = cleanName(name);
  return clean === '' ? 'summon.html' : `summon.html?name=${encodeURIComponent(clean)}`;
}

/**
 * The name in an address's query, cleaned. A blank or missing name gives nothing. Any other parameter, a "raise" one
 * included, is ignored: an address can only prefill the form, so a crafted link never starts the ritual by itself.
 */
export function readSummonParams(search: string): { name: string } | undefined {
  const name = cleanName(new URLSearchParams(search).get('name') ?? '');
  return name === '' ? undefined : { name };
}

/** Session storage of this tab: same origin only, so no other site can set it. */
export interface IntentStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Where the launcher leaves its one-time "raise this name" intent for the summon page. */
export const RAISE_KEY = 'ossuary:summon:raise';

/** The launcher's "Raise it": remember, in this tab only, that the person asked to raise this name. */
export function markRaise(storage: IntentStorage | null, name: string): void {
  try {
    storage?.setItem(RAISE_KEY, cleanName(name));
  } catch {
    // Blocked storage: the summon page then only prefills the name.
  }
}

/** True once, when the launcher in this tab asked to raise exactly this name. The intent is cleared whatever it held. */
export function takeRaise(storage: IntentStorage | null, name: string): boolean {
  try {
    const asked = storage?.getItem(RAISE_KEY) ?? null;
    storage?.removeItem(RAISE_KEY);
    return asked !== null && asked === cleanName(name);
  } catch {
    return false;
  }
}
