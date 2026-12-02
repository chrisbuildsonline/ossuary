import { describe, expect, it } from 'vitest';
import { claimMessage, claimNote } from './claim';
import type { Recall } from './data/cpsc';

const full = { name: 'DREO space heater', retailer: 'Corner shop', bought: '2026-11-05', model: 'DR-HSH015', price: 49.9, warranty_months: 12 };

const recall: Recall = {
  id: '27054',
  date: '2026-10-29',
  title: 'DREO Recalls DR-HSH015 Space Heaters Due to Fire and Burn Hazards',
  hazard: 'The recalled space heaters can overheat and ignite, posing fire and burn hazards.',
  url: 'https://www.cpsc.gov/Recalls/2027/DREO-Recalls-DR-HSH015-Space-Heaters-Due-to-Fire-and-Burn-Hazards',
  names: ['DREO Space Heaters'],
  brands: ['DREO'],
  models: [],
  remedies: ['Repair', 'Refund', 'Replace'],
};
const ctx = { warrantyEnds: '2027-11-05', returnEnds: '2026-12-05', returnOpen: false };
const recallText = (ask: string[]) =>
  [
    'Hello,',
    '',
    'My DREO space heater (model DR-HSH015), bought at Corner shop on 5 November 2026 for $49.90, may be covered by CPSC recall 27054: DREO Recalls DR-HSH015 Space Heaters Due to Fire and Burn Hazards',
    'Notice: https://www.cpsc.gov/Recalls/2027/DREO-Recalls-DR-HSH015-Space-Heaters-Due-to-Fire-and-Burn-Hazards',
    '',
    ...ask,
    'I can provide my receipt.',
  ].join('\n');

describe('claimMessage', () => {
  it('is the warranty claim when the return window is closed and there is no recall', () => {
    const m = claimMessage(full, ctx);
    expect(m).toEqual({ kind: 'warranty', title: 'Claim reminder', subject: 'Warranty claim: DREO space heater', text: claimNote(full, '2027-11-05') });
  });

  it('is a return request while the return window is open', () => {
    const m = claimMessage(full, { ...ctx, returnOpen: true });
    expect(m.kind).toBe('return');
    expect(m.title).toBe('Return it');
    expect(m.subject).toBe('Return request: DREO space heater');
    expect(m.text).toBe(
      [
        'Hello,',
        '',
        'I would like to return my DREO space heater (model DR-HSH015), bought at Corner shop on 5 November 2026 for $49.90 within the return window ending 5 December 2026.',
        '',
        'Please let me know how to send it back and how I will be refunded.',
        'I can provide my receipt.',
      ].join('\n'),
    );
  });

  it('leaves out the model, the shop and the price of a return request when they are missing', () => {
    const m = claimMessage({ name: 'Kettle', bought: '2026-02-01' }, { warrantyEnds: '2027-02-01', returnEnds: '2026-03-03', returnOpen: true });
    expect(m.text).toContain('I would like to return my Kettle, bought on 1 February 2026 within the return window ending 3 March 2026.');
    expect(m.text).not.toMatch(/undefined|null|model|\$|attached/);
  });

  it('is a recall remedy request when the return window is closed and there is a recall', () => {
    const m = claimMessage(full, { ...ctx, recall });
    expect(m.kind).toBe('recall');
    expect(m.title).toBe('Recall remedy request');
    expect(m.subject).toBe('Recall remedy request: DREO space heater');
    expect(m.text).toBe(recallText(['Please provide the remedy the notice states: a repair, a refund or a replacement.']));
  });

  it('prefers the return request to the recall while the return window is open', () => {
    expect(claimMessage(full, { ...ctx, returnOpen: true, recall }).kind).toBe('return');
  });

  it('names the remedies of the notice in plain words, in its order, joined with commas and "or"', () => {
    const ask = (remedies: string[] | undefined) => claimMessage(full, { ...ctx, recall: { ...recall, remedies } }).text.split('\n').at(-2);
    expect(ask(['Refund'])).toBe('Please provide the remedy the notice states: a refund.');
    expect(ask(['Replace', 'Refund'])).toBe('Please provide the remedy the notice states: a replacement or a refund.');
    expect(ask(['Repair', 'Refund', 'Replace'])).toBe('Please provide the remedy the notice states: a repair, a refund or a replacement.');
    expect(ask([' refund ', 'REFUND', 'Repair'])).toBe('Please provide the remedy the notice states: a refund or a repair.');
  });

  it('leaves out remedy words it does not know, and asks what the recall offers when none is left', () => {
    const ask = (remedies: string[] | undefined) => claimMessage(full, { ...ctx, recall: { ...recall, remedies } }).text;
    expect(ask(['Dispose', 'Refund'])).toContain('the notice states: a refund.');
    for (const remedies of [['Dispose', 'Label'], [], undefined]) {
      const text = ask(remedies);
      expect(text).toBe(recallText(['Please tell me what remedy the recall offers.']));
      expect(text).not.toMatch(/undefined|null/);
    }
  });

  it('works with a recall record built before remedies were kept', () => {
    const { remedies: _, ...old } = recall;
    expect(claimMessage(full, { ...ctx, recall: old }).text).toContain('Please tell me what remedy the recall offers.');
  });

  it('leaves out the model words of a recall request when the item has no model', () => {
    const { model: _, ...noModel } = full;
    const text = claimMessage(noModel, { ...ctx, recall }).text;
    expect(text).toContain('My DREO space heater, bought at Corner shop on 5 November 2026 for $49.90, may be covered by CPSC recall 27054:');
    expect(text).not.toMatch(/\(model/);
  });

  it('never says a receipt is attached and always offers it', () => {
    for (const m of [claimMessage(full, ctx), claimMessage(full, { ...ctx, returnOpen: true }), claimMessage(full, { ...ctx, recall })]) {
      expect(m.text).not.toMatch(/attached|undefined|null/i);
      expect(m.text.split('\n').at(-1)).toBe('I can provide my receipt.');
    }
  });
});

describe('claimNote', () => {
  it('writes a message ready to paste into an email, with every detail of the purchase', () => {
    expect(claimNote(full, '2027-11-05')).toBe(
      [
        'Hello,',
        '',
        'I would like to make a warranty claim for my DREO space heater (model DR-HSH015), bought at Corner shop on 5 November 2026 for $49.90.',
        'Its warranty runs until 5 November 2027.',
        '',
        'Please let me know how to get it repaired or replaced.',
        'I can provide my receipt.',
      ].join('\n'),
    );
  });

  it('never says a receipt is attached, because nothing is', () => {
    expect(claimNote(full, '2027-11-05')).not.toMatch(/attached/i);
  });

  it('leaves out the model line when the item has no model and keeps every other line', () => {
    const { model: _, ...noModel } = full;
    expect(claimNote(noModel, '2027-11-05')).toBe(
      [
        'Hello,',
        '',
        'I would like to make a warranty claim for my DREO space heater, bought at Corner shop on 5 November 2026 for $49.90.',
        'Its warranty runs until 5 November 2027.',
        '',
        'Please let me know how to get it repaired or replaced.',
        'I can provide my receipt.',
      ].join('\n'),
    );
  });

  it('leaves out the model and the price when they are missing or empty', () => {
    const note = claimNote({ name: 'Desk lamp', retailer: 'Corner shop', bought: '2026-01-31', model: '' }, '2027-01-31');
    expect(note).toContain('for my Desk lamp, bought at Corner shop on 31 January 2026.');
    expect(note).not.toMatch(/undefined|null|model|\$/);
  });

  it('writes whole-dollar prices without cents and leaves out a missing shop', () => {
    const note = claimNote({ name: 'Kettle', bought: '2026-02-01', price: 30 }, '2026-12-01');
    expect(note).toContain('for my Kettle, bought on 1 February 2026 for $30.');
    expect(note).toContain('Its warranty runs until 1 December 2026.');
  });

  it('reads the day from the string, so no time zone moves it', () => {
    expect(claimNote({ name: 'X', bought: '2026-12-31' }, '2027-01-01')).toMatch(/31 December 2026[\s\S]*1 January 2027/);
  });
});
