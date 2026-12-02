// The look a typed name gets: a motif and a palette chosen by a stable hash of the name, so different names look
// different and the same name always looks the same. Pure: no clock, no random source, no DOM, no storage.
import { type Motif, type PaletteId, palettes } from './presets';

export interface Look {
  motif: Motif;
  palette: PaletteId;
}

const MOTIF_IDS: readonly Motif[] = ['candle', 'ghost', 'hourglass'];

/** What the form starts with, and what a blank name or a preset chip gives: the first motif and the first palette. */
export const DEFAULT_LOOK: Look = { motif: 'candle', palette: palettes[0]?.id ?? 'ember' };

/** 32-bit FNV-1a over the UTF-16 code units of the text. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * The look for a name. It is trimmed and lower-cased first, so case and padding do not matter. The palette and the motif
 * read different parts of the hash, so every one of the 12 pairs can occur.
 */
export function deriveLook(name: string): Look {
  const key = name.trim().toLowerCase();
  if (key === '') return DEFAULT_LOOK;
  const h = hash(key);
  // A final mix spreads the low bits, which FNV-1a leaves weak for short names.
  const m = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  const mixed = (m ^ (m >>> 13)) >>> 0;
  return {
    palette: palettes[mixed % palettes.length]?.id ?? DEFAULT_LOOK.palette,
    motif: MOTIF_IDS[Math.floor(mixed / palettes.length) % MOTIF_IDS.length] ?? DEFAULT_LOOK.motif,
  };
}
