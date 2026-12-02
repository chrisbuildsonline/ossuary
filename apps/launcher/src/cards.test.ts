import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cards } from './cards';

describe('card teaser', () => {
  it('counts the recalls in the Warranty Wraith snapshot, so a new snapshot fails here until the line is updated', () => {
    const raw: unknown = JSON.parse(readFileSync(new URL('../../warranty-wraith/data/cpsc-recalls.raw.json', import.meta.url), 'utf8'));
    expect(Array.isArray(raw)).toBe(true);
    const teaser = cards.find((c) => c.folder === 'warranty-wraith')?.teaser;
    expect(teaser).toBe(`Checks ${(raw as unknown[]).length} recalls · writes your claim`);
  });

  it('gives a teaser to no other card', () => {
    expect(cards.filter((c) => c.teaser !== undefined).map((c) => c.folder)).toEqual(['warranty-wraith']);
  });
});
