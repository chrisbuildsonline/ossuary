import { describe, expect, it } from 'vitest';
import type { Food } from './foodkeeper';
import { foods } from './foods';
import { matchFood, resolveRow } from './match-food';

const byId = (id: string) => foods.find((f) => f.id === id) as Food;
const common = ['21', '33', '1'].map(byId);

describe('matchFood', () => {
  it('prefers an exact name, then a common food, then the shortest food whose name starts with the words', () => {
    expect(matchFood(foods, common, 'yogurt')?.name).toBe('Yogurt');
    expect(matchFood(foods, common, 'Butter')?.id).toBe('1');
    expect(matchFood(foods, common, 'egg')?.id).toBe('21');
    expect(matchFood(foods, common, 'Chicken')?.name).toBe('Chicken, whole');
    expect(matchFood(foods, common, 'banana')?.name).toBe('Bananas');
  });

  it('falls back to any food containing the words, and gives up on nonsense', () => {
    expect(matchFood(foods, common, 'spinach')?.name).toMatch(/spinach/i);
    expect(matchFood(foods, common, 'unicorn steak')).toBeUndefined();
    expect(matchFood(foods, common, '  ')).toBeUndefined();
  });
});

describe('resolveRow', () => {
  const resolve = resolveRow(foods, common);

  it('fills in the FoodKeeper entry and the first storage the food has', () => {
    expect(resolve({ name: 'Yogurt', bought: '2026-11-15' })).toEqual({ ok: true, values: { name: 'Yogurt', bought: '2026-11-15', food_id: '33', storage: 'fridge' } });
  });

  it('keeps a storage the food has and skips one it does not, saying why', () => {
    expect(resolve({ name: 'Yogurt', storage: 'freezer', bought: '2026-11-15' })).toMatchObject({ ok: true, values: { storage: 'freezer' } });
    const pantryOnly = foods.find((f) => f.days.pantry !== undefined && f.days.fridge === undefined && f.days.freezer === undefined) as Food;
    expect(resolve({ name: pantryOnly.name, storage: 'freezer' })).toEqual({ ok: false, reason: `USDA FoodKeeper has no freezer time for ${pantryOnly.name}` });
  });

  it('keeps a known FoodKeeper entry and skips a row it cannot match', () => {
    expect(resolve({ name: 'My yogurt', food_id: '33' })).toMatchObject({ ok: true, values: { food_id: '33', storage: 'fridge' } });
    expect(resolve({ name: 'Unicorn steak' })).toEqual({ ok: false, reason: 'No USDA FoodKeeper food matches “Unicorn steak”' });
    expect(resolve({ bought: '2026-11-15' })).toEqual({ ok: false, reason: 'No value for Food' });
  });
});
