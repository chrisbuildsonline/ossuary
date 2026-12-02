// What the summon form offers: four presets and four palettes. The palettes are the themes of the existing apps and of
// the launcher itself, taken by reference, so each one already passes the contrast check in both modes.
import { type Theme, defaultTheme } from '../../../../packages/ossuary-core/src/schema/index.ts';
import lich from '../../../library-lich/bone.json';
import pantry from '../../../pantry-reaper/bone.json';
import wraith from '../../../warranty-wraith/bone.json';

export type Unit = 'day' | 'week' | 'month' | 'year';
export type Motif = 'candle' | 'ghost' | 'hourglass';
export type PaletteId = 'ember' | 'spectral' | 'slate' | 'verdigris';

export interface LifespanInput {
  label: string;
  amount: number;
  unit: Unit;
}

export interface Preset {
  name: string;
  lifespans: LifespanInput[];
  /** Where this kind of thing is usually kept: fills "Where is it kept". None for a preset that has no sensible list. */
  places?: string[];
  /** Presets leave the motif and palette as the visitor chose them. */
  motif?: Motif;
}

export interface Palette {
  id: PaletteId;
  name: string;
  /** The colours and the display face. The motif is not part of a palette. */
  theme: Pick<Theme, 'accent' | 'accentInk' | 'accentTint' | 'canvas' | 'display'>;
}

// hook:spec validates every bone.json against the schema, so a JSON theme is a Theme.
const colours = (theme: object): Palette['theme'] => {
  const t = theme as Theme;
  return { accent: t.accent, accentInk: t.accentInk, accentTint: t.accentTint, canvas: t.canvas, display: t.display ?? 'inter' };
};

export const palettes: readonly Palette[] = [
  { id: 'ember', name: 'Ember', theme: colours(pantry.theme) },
  { id: 'spectral', name: 'Spectral', theme: colours(wraith.theme) },
  // The launcher's own colours: the core default theme and its slate blue accent (core tokens.css, light mode).
  { id: 'slate', name: 'Slate', theme: { ...defaultTheme, accent: '#3657c9', display: 'inter' } },
  { id: 'verdigris', name: 'Verdigris', theme: colours(lich.theme) },
];

export const presets: readonly Preset[] = [
  {
    name: 'Passport',
    lifespans: [{ label: 'Passport', amount: 10, unit: 'year' }],
    places: ['Drawer', 'Safe', 'Travel bag'],
  },
  {
    name: 'Gym pass',
    lifespans: [
      { label: 'Membership', amount: 1, unit: 'year' },
      { label: 'Freeze', amount: 1, unit: 'month' },
    ],
    places: ['Wallet', 'Gym bag'],
  },
  {
    name: 'Sourdough starter',
    lifespans: [
      { label: 'Feed', amount: 7, unit: 'day' },
      { label: 'Discard', amount: 90, unit: 'day' },
    ],
    places: ['Fridge', 'Counter'],
  },
  {
    name: 'Car inspection',
    lifespans: [
      { label: 'Inspection', amount: 1, unit: 'year' },
      { label: 'Appointment', amount: 30, unit: 'day' },
    ],
  },
];
