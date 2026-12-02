import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boneSpecJsonSchema } from './json-schema';

const checkedIn = new URL('../../bone-spec.schema.json', import.meta.url);

describe('boneSpecJsonSchema', () => {
  it('matches the checked-in bone-spec.schema.json (run `bun run schema` in packages/ossuary-core to update)', () => {
    expect(JSON.parse(readFileSync(checkedIn, 'utf8'))).toEqual(boneSpecJsonSchema);
  });

  it('lets every field kind carry an optional boolean hidden', () => {
    const fieldVariants = (boneSpecJsonSchema as {
      properties: { entity: { properties: { fields: { items: { oneOf?: unknown[]; anyOf?: unknown[] } } } } };
    }).properties.entity.properties.fields.items;
    const variants = (fieldVariants.oneOf ?? fieldVariants.anyOf ?? []) as { properties: Record<string, unknown>; required: string[] }[];
    expect(variants).toHaveLength(4);
    for (const v of variants) {
      expect(v.properties.hidden).toEqual({ type: 'boolean' });
      expect(v.required).not.toContain('hidden');
    }
  });

  it('lets a duration base carry an optional amountField', () => {
    const text = JSON.stringify(boneSpecJsonSchema);
    expect(text).toContain('"amountField"');
  });

  it('lets a lifespan carry an optional endWord of 1 to 24 characters', () => {
    const lifespan = (boneSpecJsonSchema as { properties: { lifespans: { items: { properties: Record<string, unknown>; required: string[] } } } })
      .properties.lifespans.items;
    expect(lifespan.properties.endWord).toEqual({ type: 'string', minLength: 1, maxLength: 24 });
    expect(lifespan.required).not.toContain('endWord');
  });

  it('lets copy carry an optional doneLabel of 1 to 80 characters', () => {
    const copy = (boneSpecJsonSchema as { properties: { copy: { properties: Record<string, unknown>; required?: string[] } } }).properties.copy;
    expect(copy.properties.doneLabel).toEqual({ type: 'string', minLength: 1, maxLength: 80 });
    expect(copy.required ?? []).not.toContain('doneLabel');
  });

  it('describes the structure and says the cross-field checks are not in it', () => {
    const schema = boneSpecJsonSchema as {
      title: string;
      description: string;
      additionalProperties: boolean;
      required: string[];
      properties: { lifespans: { minItems: number; maxItems: number } };
    };
    expect(schema.title).toBe('Ossuary bone spec');
    expect(schema.description).toMatch(/structure only/i);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(['id', 'name', 'version', 'entity', 'lifespans']);
    expect(schema.properties.lifespans).toMatchObject({ minItems: 1, maxItems: 4 });
  });
});
