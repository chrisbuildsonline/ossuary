// An item that fills every field of a spec, for the checks and the samples of a summoned app. Pure: the day is passed in.
import type { BoneSpec, Item } from '../../../../packages/ossuary-core/src/schema/index.ts';

/** Fills dates with `day`, numbers within their range, the first enum option and text with `text`. */
export function fillItem(spec: BoneSpec, day: string, text = 'First item'): Item {
  return Object.fromEntries(
    spec.entity.fields.map((f) => {
      switch (f.kind) {
        case 'date':
          return [f.key, day];
        case 'number':
          return [f.key, Math.min(Math.max(1, f.min ?? 1), f.max ?? Number.POSITIVE_INFINITY)];
        case 'enum':
          return [f.key, f.options[0]?.value];
        default:
          return [f.key, text];
      }
    }),
  );
}
