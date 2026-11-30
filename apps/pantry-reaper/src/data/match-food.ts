// A CSV row's food name to a FoodKeeper food, so a plain "name,date" list imports without picking each one by hand.
import type { Item } from '@ossuary/core';
import type { Food, StorageMethod } from './foodkeeper';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const head = (name: string) => fold(name.split(', ')[0] ?? name);
const methods: StorageMethod[] = ['fridge', 'pantry', 'freezer'];

/**
 * The food a typed name most likely means: an exact name, then a common food whose name starts with the words
 * (or their plural), then the shortest such food, then the shortest food that contains the words.
 */
export function matchFood(foods: readonly Food[], common: readonly Food[], name: string): Food | undefined {
  const q = fold(name);
  if (!q) return undefined;
  const heads = new Set([q, `${q}s`]);
  const shortest = (list: readonly Food[]) => [...list].sort((a, b) => a.name.length - b.name.length)[0];
  return (
    foods.find((f) => fold(f.name) === q) ??
    common.find((f) => heads.has(head(f.name))) ??
    shortest(foods.filter((f) => heads.has(head(f.name)))) ??
    shortest(foods.filter((f) => fold(f.name).includes(q)))
  );
}

/** The import resolver: fills in `food_id` and `storage`, or says why a row cannot be counted. */
export function resolveRow(foods: readonly Food[], common: readonly Food[]) {
  const byId = new Map(foods.map((f) => [f.id, f]));
  return (values: Item): { ok: true; values: Item } | { ok: false; reason: string } => {
    const name = values.name === undefined ? '' : String(values.name);
    if (!name.trim()) return { ok: false, reason: 'No value for Food' };
    const food = (values.food_id !== undefined ? byId.get(String(values.food_id)) : undefined) ?? matchFood(foods, common, name);
    if (!food) return { ok: false, reason: `No USDA FoodKeeper food matches “${name}”` };
    const storage = values.storage === undefined ? methods.find((m) => food.days[m] !== undefined) : String(values.storage);
    if (storage === undefined || food.days[storage as StorageMethod] === undefined) {
      return { ok: false, reason: `USDA FoodKeeper has no ${storage} time for ${food.name}` };
    }
    return { ok: true, values: { ...values, food_id: food.id, storage } };
  };
}
