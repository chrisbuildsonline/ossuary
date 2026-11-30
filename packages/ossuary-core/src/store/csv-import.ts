// CSV rows to items: suggest a column mapping, preview each row as valid or skipped, then commit in one transaction.
import type { BoneSpec } from '../schema/bone-spec';
import type { Field } from '../schema/fields';
import { type Item, validateItem } from '../schema/item';
import type { ImportSummary } from './backup';
import type { StoreResult } from './errors';
import type { Store } from './repo';

/** Column index to field key, or `null` to ignore the column. */
export type Mapping = Record<number, string | null>;

export interface CsvPreview {
  valid: { row: number; values: Item }[];
  skipped: { row: number; reason: string }[];
}

const normalise = (s: string) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Spreadsheet headers people use for the three roles every spec has: what it is, when it started, when it ends. */
const commonHeaders = {
  title: ['name', 'item', 'title', 'product', 'thing', 'description', 'what'],
  start: ['date', 'day', 'start', 'startdate', 'started', 'bought', 'purchased', 'purchasedate', 'opened', 'added', 'since', 'from'],
  end: ['expires', 'expiry', 'expirydate', 'expiration', 'expirationdate', 'expireson', 'ends', 'enddate', 'due', 'duedate', 'until', 'bestby', 'useby'],
};

/** The field each role maps to in this spec: the title field, the first lifespan's start day and its end-date field. */
function roleFields(spec: BoneSpec): Record<keyof typeof commonHeaders, string | undefined> {
  const isDate = (key: string) => spec.entity.fields.some((f) => f.key === key && f.kind === 'date');
  const ends = spec.lifespans.flatMap((l) => (l.base.type === 'field' ? [l.base.field] : []));
  return { title: spec.entity.titleField, start: spec.lifespans.map((l) => l.startField).find(isDate), end: ends.find(isDate) };
}

/**
 * Proposes a field for each header. First by normalised field key or label; then, for headers still free, by common
 * spreadsheet names for the title, the start day and the end day ("Item", "Date", "Expires"). Each field is used once.
 */
export function suggestMapping(spec: BoneSpec, headers: string[]): Mapping {
  const used = new Set<string>();
  const mapping: Mapping = {};
  const normalised = headers.map(normalise);
  normalised.forEach((h, column) => {
    const field = h ? spec.entity.fields.find((f) => !used.has(f.key) && (normalise(f.key) === h || normalise(f.label) === h)) : undefined;
    if (field) used.add(field.key);
    mapping[column] = field?.key ?? null;
  });
  const roles = roleFields(spec);
  normalised.forEach((h, column) => {
    if (mapping[column] !== null || !h) return;
    const role = (Object.keys(commonHeaders) as (keyof typeof commonHeaders)[]).find((r) => commonHeaders[r].includes(h));
    const key = role && roles[role];
    if (!key || used.has(key)) return;
    used.add(key);
    mapping[column] = key;
  });
  return mapping;
}

/** An app's last word on a row: fill in what the sheet did not have (a lookup id, a default), or skip it with a reason. */
export type Resolve = (values: Item) => { ok: true; values: Item } | { ok: false; reason: string };

const isoDayShape = /^\d{4}-\d{2}-\d{2}$/;
const decimal = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

type Converted = { ok: true; value: string | number } | { ok: false; reason: string };

function convert(field: Field, cell: string): Converted {
  switch (field.kind) {
    case 'text':
      return { ok: true, value: cell };
    case 'date':
      return isoDayShape.test(cell) ? { ok: true, value: cell } : { ok: false, reason: `Use YYYY-MM-DD for ${field.label}` };
    case 'number':
      return decimal.test(cell) ? { ok: true, value: Number(cell) } : { ok: false, reason: `${field.label} must be a number` };
    case 'enum': {
      const key = cell.toLowerCase();
      const option = field.options.find((o) => o.value.toLowerCase() === key || o.label.toLowerCase() === key);
      return option
        ? { ok: true, value: option.value }
        : { ok: false, reason: `${field.label} must be one of: ${field.options.map((o) => o.label).join(', ')}` };
    }
  }
}

function previewRow(spec: BoneSpec, cells: string[], mapping: Mapping, resolve?: Resolve): { ok: true; values: Item } | { ok: false; reason: string } {
  const raw = new Map<string, string>();
  cells.forEach((cell, column) => {
    const key = mapping[column];
    const value = cell.trim();
    if (key && value && !raw.has(key)) raw.set(key, value);
  });

  let values: Item = {};
  const problems = new Map<string, string>();
  for (const field of spec.entity.fields) {
    const cell = raw.get(field.key);
    if (cell === undefined) continue;
    const c = convert(field, cell);
    if (c.ok) values[field.key] = c.value;
    else problems.set(field.key, c.reason);
  }
  if (resolve && problems.size === 0) {
    const r = resolve(values);
    if (!r.ok) return r;
    values = r.values;
  }
  for (const field of spec.entity.fields) {
    if (field.required && values[field.key] === undefined && !problems.has(field.key)) {
      problems.set(field.key, `No ${field.kind === 'date' ? 'date' : 'value'} for ${field.label}`);
    }
  }

  const checked = validateItem(spec, values);
  if (!checked.ok) {
    for (const issue of checked.error) {
      const field = spec.entity.fields.find((f) => f.key === issue.path);
      if (field && !problems.has(field.key)) problems.set(field.key, `${field.label}: ${issue.message}`);
    }
  }
  if (problems.size > 0) {
    const reasons = spec.entity.fields.flatMap((f) => problems.get(f.key) ?? []);
    return { ok: false, reason: reasons.join('; ') };
  }
  return { ok: true, values };
}

/**
 * Converts parsed CSV rows (the first row is the header) into item values. Row numbers count the header as row 1.
 * Dates must be `YYYY-MM-DD`; enum cells match an option's value or label, ignoring case. Blank rows are ignored.
 * `resolve`, when given, sees each row whose cells all converted, before required fields are checked.
 */
export function previewCsvImport(spec: BoneSpec, rows: string[][], mapping: Mapping, resolve?: Resolve): CsvPreview {
  const preview: CsvPreview = { valid: [], skipped: [] };
  rows.forEach((cells, index) => {
    if (index === 0 || cells.every((c) => c.trim() === '')) return;
    const row = index + 1;
    const r = previewRow(spec, cells, mapping, resolve);
    if (r.ok) preview.valid.push({ row, values: r.values });
    else preview.skipped.push({ row, reason: r.reason });
  });
  return preview;
}

/** Writes every valid preview row as a new item, all in one transaction. Never throws. */
export async function commitCsvImport(store: Store, preview: CsvPreview): Promise<StoreResult<ImportSummary>> {
  const r = await store.createMany(preview.valid.map((v) => v.values));
  if (r.ok || r.error.code !== 'invalid') return r;
  const issues = r.error.issues.map((issue) => ({
    ...issue,
    path: issue.path.replace(/^items\[(\d+)\]/, (whole, i: string) => {
      const row = preview.valid[Number(i)]?.row;
      return row === undefined ? whole : `row ${row}`;
    }),
  }));
  return { ok: false, error: { code: 'invalid', issues } };
}
