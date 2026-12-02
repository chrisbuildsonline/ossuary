// share.ts: a bone spec in an address hash and back (summon-an-app, requirement 35).
// Pure: no DOM, window, storage, clock or network. A payload is `z.<base64url>` (deflate-raw) or `p.<base64url>` (plain,
// for a browser without CompressionStream). The prefix says which, so a reader never has to guess.
// A payload from an address is untrusted: decodeSpec checks its size while it reads, and the result goes through parseBoneSpec.
import { type BoneSpec, parseBoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { type Motif, type SummonInput } from './build-spec';
import { palettes } from './presets';

/** The most a payload may be in characters, and the most a decoded spec may be in bytes. */
export const MAX_SHARE_BYTES = 8192;

const COMPRESSED = 'z.';
const PLAIN = 'p.';
const ALPHABET = /^[A-Za-z0-9_-]+$/;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(body: string): Uint8Array {
  const standard = body.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(standard + '='.repeat((4 - (standard.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

const streamOf = (bytes: Uint8Array): ReadableStream<Uint8Array> =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });

/** The bytes through a (de)compression stream. The cast only narrows the DOM typing of the writable side to the bytes we write. */
const through = (bytes: Uint8Array, transform: CompressionStream | DecompressionStream): ReadableStream<Uint8Array> =>
  streamOf(bytes).pipeThrough(transform as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);

/** Reads a stream to the end, or gives nothing as soon as it has produced more than `limit` bytes (and stops it). */
async function readAll(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array | undefined> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** The payload for a spec, or nothing when the spec is too large to share. Never throws. */
export async function encodeSpec(spec: BoneSpec): Promise<string | undefined> {
  try {
    const json = new TextEncoder().encode(JSON.stringify(spec));
    if (json.length > MAX_SHARE_BYTES) return undefined;
    let payload: string;
    if (typeof CompressionStream === 'undefined') {
      payload = PLAIN + toBase64Url(json);
    } else {
      const packed = await readAll(through(json, new CompressionStream('deflate-raw')), MAX_SHARE_BYTES * 2);
      if (!packed) return undefined;
      payload = COMPRESSED + toBase64Url(packed);
    }
    return payload.length > MAX_SHARE_BYTES ? undefined : payload;
  } catch {
    return undefined;
  }
}

/** The spec a payload stands for, or nothing for anything broken, oversized or not a valid bone spec. Never throws. */
export async function decodeSpec(payload: string): Promise<BoneSpec | undefined> {
  try {
    if (typeof payload !== 'string' || payload.length > MAX_SHARE_BYTES) return undefined;
    const prefix = payload.slice(0, 2);
    const body = payload.slice(2);
    if ((prefix !== COMPRESSED && prefix !== PLAIN) || !ALPHABET.test(body)) return undefined;

    let bytes: Uint8Array | undefined = fromBase64Url(body);
    if (prefix === COMPRESSED) {
      if (typeof DecompressionStream === 'undefined') return undefined;
      bytes = await readAll(through(bytes, new DecompressionStream('deflate-raw')), MAX_SHARE_BYTES);
    } else if (bytes.length > MAX_SHARE_BYTES) {
      bytes = undefined;
    }
    if (!bytes) return undefined;

    const parsed = parseBoneSpec(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    return parsed.ok ? parsed.value : undefined;
  } catch {
    return undefined;
  }
}

/** The payload in an address hash `#spec=<payload>`, and nothing for any other hash. */
export function readSharePayload(hash: string): string | undefined {
  return /^#spec=([A-Za-z0-9._-]+)$/.exec(hash)?.[1];
}

/** The absolute address of summon.html (next to `base`) that carries the payload in its hash. */
export function shareLink(base: string, payload: string): string {
  const url = new URL('summon.html', base);
  url.search = '';
  url.hash = `spec=${payload}`;
  return url.href;
}

const MOTIFS: readonly Motif[] = ['candle', 'ghost', 'hourglass'];
const same = (a: string | undefined, b: string | undefined): boolean => a !== undefined && b !== undefined && a.toLowerCase() === b.toLowerCase();

/**
 * The form input a spec stands for, or nothing when the form cannot show it (a lifespan that is not a plain duration, a motif
 * or colours outside the form's choices). The page fills the form from this and raises from the form's own buildSpec,
 * so a shared spec can never bring in anything the form could not make.
 */
export function inputFromSpec(spec: BoneSpec): SummonInput | undefined {
  const motif = MOTIFS.find((m) => m === spec.theme?.motif);
  const palette = palettes.find((p) => same(p.theme.accent, spec.theme?.accent) && same(p.theme.canvas, spec.theme?.canvas));
  if (!motif || !palette) return undefined;
  const lifespans: SummonInput['lifespans'] = [];
  for (const l of spec.lifespans) {
    if (l.base.type !== 'duration') return undefined;
    lifespans.push({ label: l.label, amount: l.base.amount, unit: l.base.unit });
  }
  return { name: spec.name, lifespans, motif, palette: palette.id };
}
