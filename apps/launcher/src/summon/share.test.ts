// @vitest-environment node
// share.ts: a bone spec in a URL hash and back (requirement 35). Pure, so it runs in plain node.
// The launcher has no node_modules of its own; fast-check is a dev dependency of packages/ossuary-core.
import fc from '../../../../packages/ossuary-core/node_modules/fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type BoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { type SummonInput, buildSpec } from './build-spec';
import { palettes, presets } from './presets';
import { MAX_SHARE_BYTES, decodeSpec, encodeSpec, inputFromSpec, readSharePayload, shareLink } from './share';

afterEach(() => vi.unstubAllGlobals());

const text = fc.stringMatching(/^[A-Za-z][A-Za-z0-9 ]{0,30}$/);
const lifespan = fc.record({
  label: text,
  amount: fc.integer({ min: 1, max: 999 }),
  unit: fc.constantFrom('day', 'week', 'month', 'year'),
});
const inputs: fc.Arbitrary<SummonInput> = fc.record({
  name: text,
  lifespans: fc.array(lifespan, { minLength: 1, maxLength: 4 }),
  motif: fc.constantFrom('candle', 'ghost', 'hourglass'),
  palette: fc.constantFrom(...palettes.map((p) => p.id)),
});
const specs = inputs.map((i) => buildSpec(i).spec).filter((s): s is BoneSpec => s !== undefined);

const passport = (): BoneSpec => {
  const first = presets[0];
  const spec = buildSpec({ name: first?.name ?? 'Passport', lifespans: first?.lifespans ?? [], motif: 'candle', palette: 'ember' }).spec;
  if (!spec) throw new Error('the Passport preset must build');
  return spec;
};

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

describe('encodeSpec and decodeSpec', () => {
  it('round trips every spec that buildSpec makes', async () => {
    await fc.assert(
      fc.asyncProperty(specs, async (spec) => {
        const payload = await encodeSpec(spec);
        expect(payload).toBeDefined();
        expect(await decodeSpec(payload ?? '')).toEqual(spec);
      }),
      { numRuns: 60 },
    );
  });

  it('compresses with deflate-raw and tags the payload "z."', async () => {
    const payload = (await encodeSpec(passport())) ?? '';
    expect(payload.startsWith('z.')).toBe(true);
    expect(payload.slice(2)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(payload.length).toBeLessThan(JSON.stringify(passport()).length);
  });

  it('writes plain base64url tagged "p." without CompressionStream, and still reads it', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const payload = (await encodeSpec(passport())) ?? '';
    expect(payload.startsWith('p.')).toBe(true);
    expect(payload.slice(2)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodeSpec(payload)).toEqual(passport());
    vi.unstubAllGlobals();
    expect(await decodeSpec(payload)).toEqual(passport());
  });

  it('reads a plain payload even when DecompressionStream is missing, but not a compressed one', async () => {
    const compressed = (await encodeSpec(passport())) ?? '';
    vi.stubGlobal('DecompressionStream', undefined);
    expect(await decodeSpec(compressed)).toBeUndefined();
    vi.stubGlobal('CompressionStream', undefined);
    const plain = (await encodeSpec(passport())) ?? '';
    expect(await decodeSpec(plain)).toEqual(passport());
  });

  it('keeps every built spec well inside the 8 KB limit', async () => {
    const biggest = buildSpec({
      name: 'N'.repeat(64),
      lifespans: ['a', 'b', 'c', 'd'].map((c) => ({ label: c.repeat(60), amount: 999, unit: 'year' as const })),
      motif: 'ghost',
      palette: 'verdigris',
    }).spec;
    expect(biggest).toBeDefined();
    expect(JSON.stringify(biggest).length).toBeLessThan(MAX_SHARE_BYTES);
    expect(await decodeSpec((await encodeSpec(biggest as BoneSpec)) ?? '')).toEqual(biggest);
  });

  it.each([
    ['an empty string', ''],
    ['no prefix', 'abcdef'],
    ['an unknown prefix', 'x.abcdef'],
    ['an empty body', 'z.'],
    ['characters outside base64url', 'p.ab+/=cd'],
    ['a space', 'p.ab cd'],
    ['base64url that is not JSON', `p.${toBase64Url(new TextEncoder().encode('not json'))}`],
    ['JSON that is not a spec', `p.${toBase64Url(new TextEncoder().encode('{"hello":1}'))}`],
    ['JSON null', `p.${toBase64Url(new TextEncoder().encode('null'))}`],
    ['bytes that are not UTF-8', `p.${toBase64Url(new Uint8Array([0xff, 0xfe, 0xfd]))}`],
    ['a z. body that is not deflate', `z.${toBase64Url(new Uint8Array([1, 2, 3, 4, 5]))}`],
    ['a length that base64 cannot have', 'p.a'],
  ])('gives nothing for %s, and does not throw', async (_name, payload) => {
    await expect(decodeSpec(payload)).resolves.toBeUndefined();
  });

  it('gives nothing for a spec that parseBoneSpec rejects', async () => {
    const broken = { ...passport(), version: 'one' };
    const payload = `p.${toBase64Url(new TextEncoder().encode(JSON.stringify(broken)))}`;
    expect(await decodeSpec(payload)).toBeUndefined();
  });

  it('gives nothing for a payload longer than 8 KB, even a valid one', async () => {
    const padded = { ...passport(), notes: 'x'.repeat(MAX_SHARE_BYTES) };
    const payload = `p.${toBase64Url(new TextEncoder().encode(JSON.stringify(padded)))}`;
    expect(payload.length).toBeGreaterThan(MAX_SHARE_BYTES);
    expect(await decodeSpec(payload)).toBeUndefined();
    expect(await decodeSpec(`p.${'A'.repeat(MAX_SHARE_BYTES)}`)).toBeUndefined();
  });

  it('gives nothing for a small payload that inflates past 8 KB', async () => {
    const bomb = await deflateRaw(new Uint8Array(MAX_SHARE_BYTES * 50));
    const payload = `z.${toBase64Url(bomb)}`;
    expect(payload.length).toBeLessThan(MAX_SHARE_BYTES);
    expect(await decodeSpec(payload)).toBeUndefined();
  });

  it('makes no payload for a spec that is over the limit', async () => {
    const huge = { ...passport(), notes: 'x'.repeat(MAX_SHARE_BYTES * 2) } as unknown as BoneSpec;
    vi.stubGlobal('CompressionStream', undefined);
    expect(await encodeSpec(huge)).toBeUndefined();
  });
});

describe('readSharePayload and shareLink', () => {
  it('reads the payload of a #spec= hash and nothing else', () => {
    expect(readSharePayload('#spec=abc')).toBe('abc');
    expect(readSharePayload('#spec=z.AbC_-9')).toBe('z.AbC_-9');
    for (const hash of ['', '#', '#spec=', '#other=1', '#spec', '#spec=a&x=1', '#x=1&spec=abc', 'spec=abc', '#spec=a b']) {
      expect(readSharePayload(hash)).toBeUndefined();
    }
  });

  it('makes an absolute summon.html address with the payload in the hash', () => {
    expect(shareLink('https://x.test/ossuary/summon.html?a=1#old', 'abc')).toBe('https://x.test/ossuary/summon.html#spec=abc');
    expect(shareLink('https://x.test/ossuary/', 'abc')).toBe('https://x.test/ossuary/summon.html#spec=abc');
    expect(shareLink('https://x.test/ossuary/index.html', 'z.q')).toBe('https://x.test/ossuary/summon.html#spec=z.q');
  });

  it('reads back what it wrote', () => {
    const link = shareLink('https://x.test/', 'z.AbC_-9');
    expect(readSharePayload(new URL(link).hash)).toBe('z.AbC_-9');
  });
});

describe('inputFromSpec', () => {
  const trimmed = (input: SummonInput): SummonInput => ({
    ...input,
    name: input.name.trim(),
    lifespans: input.lifespans.map((l) => ({ ...l, label: l.label.trim() })),
  });

  it('gives back the form input that built the spec (fast-check)', () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const spec = buildSpec(input).spec;
        fc.pre(spec !== undefined);
        expect(inputFromSpec(spec as BoneSpec)).toEqual(trimmed(input));
      }),
      { numRuns: 100 },
    );
  });

  it('gives back every preset in every motif and palette', () => {
    for (const preset of presets) {
      for (const palette of palettes) {
        for (const motif of ['candle', 'ghost', 'hourglass'] as const) {
          const input = { name: preset.name, lifespans: preset.lifespans, motif, palette: palette.id };
          const spec = buildSpec(input).spec as BoneSpec;
          expect(inputFromSpec(spec)).toEqual(input);
        }
      }
    }
  });

  it('gives nothing for what the form cannot show', () => {
    const spec = passport();
    const first = spec.lifespans[0] as BoneSpec['lifespans'][number];
    const withBase = { ...spec, lifespans: [{ ...first, base: { type: 'field', field: 'start_1' } }] } as unknown as BoneSpec;
    expect(inputFromSpec(withBase)).toBeUndefined();
    const motif = { ...spec, theme: { ...spec.theme, motif: 'bat' } } as unknown as BoneSpec;
    expect(inputFromSpec(motif)).toBeUndefined();
    const noMotif = { ...spec, theme: { ...spec.theme, motif: undefined } } as unknown as BoneSpec;
    expect(inputFromSpec(noMotif)).toBeUndefined();
    const colour = { ...spec, theme: { ...spec.theme, accent: '#123456' } } as unknown as BoneSpec;
    expect(inputFromSpec(colour)).toBeUndefined();
    const noTheme = { ...spec, theme: undefined } as unknown as BoneSpec;
    expect(inputFromSpec(noTheme)).toBeUndefined();
  });
});
