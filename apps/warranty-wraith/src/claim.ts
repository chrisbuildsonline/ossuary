// The ready-to-send messages of the claim sheet: a return request, a recall remedy request and the warranty claim
// (which the claim reminder also carries in its calendar event). Pure: no clock, no network.
import type { Item } from '@ossuary/core';
import type { Recall } from './data/cpsc';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-11-05" -> "5 November 2026", read from the string so no time zone moves the day. */
export const longDay = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** "DREO space heater (model DR-HSH015)": the model words are left out when there is no model. */
const itemOf = (values: Item) => {
  const model = text(values.model);
  return `${text(values.name)}${model ? ` (model ${model})` : ''}`;
};
/** "at Corner shop on 5 November 2026 for $49.90", each part left out when its value is missing. */
function boughtOf(values: Item): string {
  const retailer = text(values.retailer);
  const price = typeof values.price === 'number' ? `$${Number.isInteger(values.price) ? values.price : values.price.toFixed(2)}` : '';
  return [retailer && `at ${retailer}`, typeof values.bought === 'string' && `on ${longDay(values.bought)}`, price && `for ${price}`].filter(Boolean).join(' ');
}

export function claimNote(values: Item, warrantyEnds: string): string {
  return [
    'Hello,',
    '',
    `I would like to make a warranty claim for my ${itemOf(values)}, bought ${boughtOf(values)}.`,
    `Its warranty runs until ${longDay(warrantyEnds)}.`,
    '',
    'Please let me know how to get it repaired or replaced.',
    'I can provide my receipt.',
  ].join('\n');
}

export type ClaimKind = 'return' | 'recall' | 'warranty';
export interface ClaimMessage {
  kind: ClaimKind;
  /** The title of the claim sheet. */
  title: string;
  /** The subject of the email. */
  subject: string;
  text: string;
}
export interface ClaimContext {
  warrantyEnds: string;
  /** The day the return window ends; the return request needs it. */
  returnEnds?: string;
  /** Whether the return window has not closed yet; the app reads this from the engine. */
  returnOpen: boolean;
  /** The best open (not dismissed) recall match, when there is one. */
  recall?: Recall;
}

const REMEDY_WORDS: Record<string, string> = { refund: 'a refund', repair: 'a repair', replace: 'a replacement' };
/** "a repair, a refund or a replacement" from the notice's options; words it does not know are left out. */
function remedyWords(options: readonly string[] | undefined): string {
  const words = [...new Set((options ?? []).map((o) => REMEDY_WORDS[o.trim().toLowerCase()]).filter((w): w is string => w !== undefined))];
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words.at(-1)}` : (words[0] ?? '');
}

/** The sheet's message: a return request while the return window is open, else a recall remedy request, else the warranty claim. */
export function claimMessage(values: Item, ctx: ClaimContext): ClaimMessage {
  const name = text(values.name);
  if (ctx.returnOpen && ctx.returnEnds) {
    return {
      kind: 'return',
      title: 'Return it',
      subject: `Return request: ${name}`,
      text: [
        'Hello,',
        '',
        `I would like to return my ${itemOf(values)}, bought ${boughtOf(values)} within the return window ending ${longDay(ctx.returnEnds)}.`,
        '',
        'Please let me know how to send it back and how I will be refunded.',
        'I can provide my receipt.',
      ].join('\n'),
    };
  }
  const { recall } = ctx;
  if (recall) {
    const remedy = remedyWords(recall.remedies);
    return {
      kind: 'recall',
      title: 'Recall remedy request',
      subject: `Recall remedy request: ${name}`,
      text: [
        'Hello,',
        '',
        `My ${itemOf(values)}, bought ${boughtOf(values)}, may be covered by CPSC recall ${recall.id}: ${recall.title}`,
        `Notice: ${recall.url}`,
        '',
        remedy ? `Please provide the remedy the notice states: ${remedy}.` : 'Please tell me what remedy the recall offers.',
        'I can provide my receipt.',
      ].join('\n'),
    };
  }
  return { kind: 'warranty', title: 'Claim reminder', subject: `Warranty claim: ${name}`, text: claimNote(values, ctx.warrantyEnds) };
}
