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

/** Where "Raise it" on the launcher goes: the plain summon page for a blank name, otherwise the name and raise=1. */
export function summonUrl(name: string): string {
  const clean = cleanName(name);
  return clean === '' ? 'summon.html' : `summon.html?name=${encodeURIComponent(clean)}&raise=1`;
}

/** The name and the raise flag in an address's query, cleaned. A blank or missing name gives nothing. Other parameters are ignored. */
export function readSummonParams(search: string): { name: string; raise: boolean } | undefined {
  const params = new URLSearchParams(search);
  const name = cleanName(params.get('name') ?? '');
  if (name === '') return undefined;
  return { name, raise: params.get('raise') === '1' };
}
