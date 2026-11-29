// Procedural decay motifs: pure (fraction, tone, size) => SVG string. Numbers only, so the markup is safe to inline.
import type { Tone } from '../../schema/stages';
import { candle } from './candle';
import { ghost } from './ghost';
import { hourglass } from './hourglass';
import type { Motif, MotifSize } from './shared';

export { type Motif, type MotifSize, motifSizes, quantise } from './shared';

const motifs = { candle, ghost, hourglass } as const;

/** `gutter` adds the parts a dead motif needs for its last breath (DESIGN.md section 5); they are hidden at rest. */
export function motifSvg(motif: Motif, fraction: number, tone: Tone, size: MotifSize, gutter = false): string {
  return motif === 'hourglass' ? hourglass(fraction, tone, size) : motifs[motif](fraction, tone, size, gutter);
}

export { candle, ghost, hourglass };
