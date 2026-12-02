// buildSpec: the form's input in, a bone spec out. Pure and deterministic: no clock, no DOM, no storage.
import { type BoneSpec, parseBoneSpec } from '../../../../packages/ossuary-core/src/schema/index.ts';
import { type LifespanInput, type Motif, type PaletteId, type Unit, palettes } from './presets';

export type { LifespanInput, Motif, PaletteId, Unit };

export interface SummonInput {
  name: string;
  /** 1 to 4 lifespans. */
  lifespans: LifespanInput[];
  motif: Motif;
  palette: PaletteId;
}

export interface BuildResult {
  spec?: BoneSpec;
  /** Every problem as `path: message`. Empty when there is a spec. */
  issues: string[];
}

/** Ids a summoned app may not take: the built-in app folders and the launcher's own pages and storage names. */
export const RESERVED_IDS = ['pantry-reaper', 'warranty-wraith', 'library-lich', 'launcher', 'summon', 'summoned'] as const;

const UNITS: readonly Unit[] = ['day', 'week', 'month', 'year'];
const MOTIFS: readonly Motif[] = ['candle', 'ghost', 'hourglass'];
const DAYS_PER_UNIT: Record<Unit, number> = { day: 1, week: 7, month: 30, year: 365 };
const EMPTY_ART: Record<Motif, 'candle-jar-moon' | 'ghost-parcel' | 'hourglass-side'> = {
  candle: 'candle-jar-moon',
  ghost: 'ghost-parcel',
  hourglass: 'hourglass-side',
};

// The schema allows 80 characters for a label. The copy and the "Start of <label>" labels add words around these.
const MAX_NAME = 64;
const MAX_LABEL = 60;
// The schema allows a stage threshold of at most 9999 days.
const MAX_THRESHOLD = 9999;

/** Lower-case ascii words from any text: accents folded, everything else a separator. */
function fold(text: string, separator: string): string {
  const words = text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, separator);
  return words.replace(new RegExp(`^${separator}+|${separator}+$`, 'g'), '');
}

/** The spec id for a name: a to z, digits and `-`, starting with a letter, at most 40 characters. */
export function slugId(name: string): string {
  let id = fold(name, '-');
  if (id === '') return 'thing';
  if (!/^[a-z]/.test(id)) id = `a-${id}`;
  return id.slice(0, 40).replace(/-+$/, '');
}

/** A lifespan id (a to z, digits and `_`), unique among `taken`. */
function lifespanId(label: string, taken: Set<string>): string {
  let base = fold(label, '_');
  if (base === '') base = 'lifespan';
  if (!/^[a-z]/.test(base)) base = `l_${base}`;
  base = base.slice(0, 36).replace(/_+$/, '');
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}_${n}`;
  taken.add(id);
  return id;
}

const ceilPercent = (days: number, percent: number) => Math.ceil((days * percent) / 100);
/** The words have to fit the time left: "Last days" is at most a week before the end, "Ending soon" at most 90 days. */
const MAX_SOON = 90;
const MAX_URGENT = 7;

/** `[first, soon, urgent, last]`, minus any middle stage whose threshold does not fall below the one before it. */
function stagesFor(days: number) {
  const threshold = (percent: number, cap: number) => Math.min(MAX_THRESHOLD, cap, Math.max(1, ceilPercent(days, percent)));
  const middle = [
    { id: 'soon', label: 'Ending soon', tone: 'soon' as const, enterAtDays: threshold(25, MAX_SOON) },
    { id: 'urgent', label: 'Last days', tone: 'urgent' as const, enterAtDays: threshold(7, MAX_URGENT) },
  ];
  const kept: typeof middle = [];
  for (const stage of middle) {
    const previous = kept.at(-1)?.enterAtDays ?? Number.POSITIVE_INFINITY;
    if (stage.enterAtDays < previous) kept.push(stage);
  }
  return [{ id: 'fresh', label: 'Active', tone: 'fresh' as const }, ...kept, { id: 'ended', label: 'Ended', tone: 'dead' as const }];
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const blank = (x: unknown) => typeof x !== 'string' || x.trim() === '';

/** Problems with the input itself, before any spec is built. */
function inputIssues(input: Record<string, unknown>): string[] {
  const issues: string[] = [];
  if (blank(input.name)) issues.push('name: Give your thing a name.');
  else if ((input.name as string).trim().length > MAX_NAME) issues.push(`name: Use ${MAX_NAME} characters or fewer.`);

  const lifespans = input.lifespans;
  if (!Array.isArray(lifespans) || lifespans.length < 1 || lifespans.length > 4) issues.push('lifespans: Add 1 to 4 lifespans.');
  if (Array.isArray(lifespans)) {
    lifespans.forEach((raw: unknown, i) => {
      const l = isRecord(raw) ? raw : {};
      if (blank(l.label)) issues.push(`lifespans[${i}].label: Give this lifespan a label.`);
      else if ((l.label as string).trim().length > MAX_LABEL) issues.push(`lifespans[${i}].label: Use ${MAX_LABEL} characters or fewer.`);
      if (typeof l.amount !== 'number' || !Number.isInteger(l.amount) || l.amount < 1 || l.amount > 999) {
        issues.push(`lifespans[${i}].amount: Use a whole number from 1 to 999.`);
      }
      if (!UNITS.includes(l.unit as Unit)) issues.push(`lifespans[${i}].unit: Choose days, weeks, months or years.`);
    });
  }
  if (!MOTIFS.includes(input.motif as Motif)) issues.push('motif: Choose a candle, a ghost or an hourglass.');
  if (!palettes.some((p) => p.id === input.palette)) issues.push('palette: Choose one of the four palettes.');
  return issues;
}

export function buildSpec(input: SummonInput): BuildResult {
  const raw: Record<string, unknown> = isRecord(input) ? input : {};
  const problems = inputIssues(raw);
  if (problems.length > 0) return { issues: problems };

  const name = input.name.trim();
  const id = slugId(name);
  if ((RESERVED_IDS as readonly string[]).includes(id)) {
    return { issues: [`id: "${id}" is taken by a built-in app or a launcher page. Choose a different name.`] };
  }

  const palette = palettes.find((p) => p.id === input.palette);
  const many = input.lifespans.length > 1;
  const taken = new Set<string>();
  const candidate = {
    id,
    name,
    version: 1,
    entity: {
      titleField: 'name',
      fields: [
        // The field is called "Name" on the add form. The app's own name is in `name`, the wordmark and the copy.
        { key: 'name', kind: 'text', label: 'Name', required: true },
        ...input.lifespans.map((l, i) => ({
          key: `start_${i + 1}`,
          kind: 'date',
          label: many ? `Start of ${l.label.trim()}` : 'Start date',
          required: true,
        })),
      ],
    },
    lifespans: input.lifespans.map((l, i) => ({
      id: lifespanId(l.label, taken),
      label: l.label.trim(),
      startField: `start_${i + 1}`,
      base: { type: 'duration', amount: l.amount, unit: l.unit },
      stages: stagesFor(l.amount * DAYS_PER_UNIT[l.unit]),
    })),
    theme: { ...palette?.theme, motif: input.motif, emptyArt: EMPTY_ART[input.motif], wordmark: name },
    copy: { emptyTitle: `No ${name} yet.`, emptyBody: `Add your first ${name}.`, addLabel: `Add ${name}` },
  };

  const parsed = parseBoneSpec(candidate);
  if (!parsed.ok) return { issues: parsed.error.map((e) => (e.path === '' ? e.message : `${e.path}: ${e.message}`)) };
  return { spec: parsed.value, issues: [] };
}
