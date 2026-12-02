// The address between the launcher's name box and the summon page (summon-an-app, requirement 27).
import fc from '../../../../packages/ossuary-core/node_modules/fast-check';
import { describe, expect, it } from 'vitest';
import { NAME_MAX, RAISE_KEY, cleanName, markRaise, readSummonParams, summonUrl, takeRaise } from './params';

const queryOf = (url: string): string => url.slice(url.indexOf('?'));

describe('cleanName', () => {
  it('trims, drops control characters and cuts to 60 characters', () => {
    expect(cleanName('  Passport  ')).toBe('Passport');
    expect(cleanName('Pass\u0000port\u0007\n')).toBe('Passport');
    expect(NAME_MAX).toBe(60);
    expect(cleanName('x'.repeat(100))).toBe('x'.repeat(60));
    // A cut never leaves a space at the end.
    expect(cleanName(`${'x'.repeat(59)} tail`)).toBe('x'.repeat(59));
  });

  it('never cuts a character in half', () => {
    const cut = cleanName('\u{1F9B4}'.repeat(80));
    expect([...cut]).toHaveLength(60);
    expect(cut).toBe('\u{1F9B4}'.repeat(60));
  });

  it('turns a name of only blanks and control characters into nothing', () => {
    expect(cleanName('   \t\n')).toBe('');
    expect(cleanName('\u0000\u0001')).toBe('');
  });
});

describe('summonUrl', () => {
  it('is the plain summon page for a blank name, as the old link was', () => {
    expect(summonUrl('')).toBe('summon.html');
    expect(summonUrl('   ')).toBe('summon.html');
    expect(summonUrl('\u0000')).toBe('summon.html');
  });

  it('carries only the encoded name: an address can prefill, never raise', () => {
    expect(summonUrl('Passport')).toBe('summon.html?name=Passport');
    expect(summonUrl('Smoke alarm & co')).toBe('summon.html?name=Smoke%20alarm%20%26%20co');
    expect(summonUrl('  Gym pass ')).toBe('summon.html?name=Gym%20pass');
  });

  it('cuts a long name to 60 characters', () => {
    expect(summonUrl('a'.repeat(90))).toBe(`summon.html?name=${'a'.repeat(60)}`);
  });
});

describe('readSummonParams', () => {
  it('reads the name that summonUrl writes', () => {
    expect(readSummonParams(queryOf(summonUrl('Smoke alarm & co')))).toEqual({ name: 'Smoke alarm & co' });
  });

  it('gives nothing for a missing or blank name', () => {
    expect(readSummonParams('')).toBeUndefined();
    expect(readSummonParams('?raise=1')).toBeUndefined();
    expect(readSummonParams('?name=&raise=1')).toBeUndefined();
    expect(readSummonParams('?name=%20%20&raise=1')).toBeUndefined();
    expect(readSummonParams('?name=%00')).toBeUndefined();
  });

  it('ignores a raise parameter: a crafted link only prefills the name', () => {
    expect(readSummonParams('?name=Passport&raise=1')).toEqual({ name: 'Passport' });
  });

  it('ignores other parameters and treats the name as text, not markup', () => {
    expect(readSummonParams('?x=1&name=%3Cimg%20src%3Dx%3E&raise=1&y=2')).toEqual({ name: '<img src=x>' });
  });

  it('cleans what it reads', () => {
    expect(readSummonParams(`?name=${'z'.repeat(200)}`)?.name).toBe('z'.repeat(60));
    expect(readSummonParams('?name=%20Gym%07%20pass%20')?.name).toBe('Gym pass');
  });

  it('is the inverse of summonUrl for any name that cleaning leaves alone', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 80 }).filter((s) => cleanName(s) === s && s !== ''),
        (name) => {
          expect(readSummonParams(queryOf(summonUrl(name)))).toEqual({ name });
        },
      ),
    );
  });
});

describe('the raise intent (same-origin session storage, read once)', () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
  };

  it('raises only for the name the launcher marked, once', () => {
    const s = store();
    markRaise(s, '  Passport ');
    expect(s.m.get(RAISE_KEY)).toBe('Passport');
    expect(takeRaise(s, 'Passport')).toBe(true);
    expect(s.m.has(RAISE_KEY)).toBe(false);
    expect(takeRaise(s, 'Passport')).toBe(false);
  });

  it('does not raise for a crafted link with no intent, or an intent for another name, and clears it either way', () => {
    const s = store();
    expect(takeRaise(s, 'Passport')).toBe(false);
    markRaise(s, 'Gym pass');
    expect(takeRaise(s, 'Passport')).toBe(false);
    expect(s.m.has(RAISE_KEY)).toBe(false);
  });

  it('does not raise when storage is blocked', () => {
    expect(takeRaise(null, 'Passport')).toBe(false);
    expect(() => markRaise(null, 'Passport')).not.toThrow();
  });
});
