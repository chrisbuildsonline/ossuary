// A loan is due, not expiring: the spec sets the word the core writes for the end (summon-an-app, Requirement 25).
// This file is Library Lich's own; the files scaffolded from the bone-forge template stay as they are.
import { evaluate } from '@ossuary/core/engine';
import { describe, expect, it } from 'vitest';
// Only pure text and crossing code: the UI entry would register every element.
import { stageCrossings } from '../../../packages/ossuary-core/src/alerts/crossings';
import { endLine } from '../../../packages/ossuary-core/src/alerts/end-text';
import { crossingMessage } from '../../../packages/ossuary-core/src/alerts/messages';
import { accessibleName, expirySentence } from '../../../packages/ossuary-core/src/ui/countdown';
import bone from '../bone.json';
import { boneSpec } from './spec';

const DAY = '2026-11-18';

describe('the word for the end of a loan', () => {
  it('is "Due" in bone.json, and the parsed spec keeps it', () => {
    expect(bone.lifespans.map((l) => (l as { endWord?: string }).endWord)).toEqual(['Due']);
    expect(boneSpec.lifespans[0]?.endWord).toBe('Due');
  });

  it('reads "Loan: due in 20 days" and "due 3 days ago", never "expires"', () => {
    const borrowed = (day: string) => ({ title: 'A book', borrowed: day, loan_days: 21 });
    const live = evaluate(boneSpec, borrowed('2026-11-17'), { day: DAY });
    if (!live.ok) throw new Error(JSON.stringify(live.error));
    const loan = live.value.lifespans[0];
    if (!loan) throw new Error('no loan');
    expect(loan.endWord).toBe('Due');
    expect(expirySentence(loan, { day: DAY })).toBe('due in 20 days, Tuesday 8 December');
    expect(accessibleName('A book', live.value, { day: DAY })).toBe('A book. On loan. Due in 20 days, Tuesday 8 December.');

    const late = evaluate(boneSpec, borrowed('2026-10-25'), { day: DAY });
    if (!late.ok) throw new Error(JSON.stringify(late.error));
    expect(accessibleName('A book', late.value, { day: DAY })).toMatch(/^A book\. Overdue\. Due 3 days ago, /);
    expect(accessibleName('A book', late.value, { day: DAY }).toLowerCase()).not.toContain('expire');
  });
});

describe('the same word in the home line and the stage alerts', () => {
  const dracula = { title: 'Dracula', borrowed: '2026-10-28', loan_days: 21 };

  it('reads "Dracula: due today" and "Frankenstein: due in 2 days", with no "Loan" in front', () => {
    const ctx = { label: 'Loan', lifespanCount: 1, endWord: 'Due', appName: boneSpec.name };
    expect(endLine({ ...ctx, title: 'Dracula' }, 0)).toBe('Dracula: due today');
    expect(endLine({ ...ctx, title: 'Frankenstein' }, 2)).toBe('Frankenstein: due in 2 days');
  });

  it('words the notification "Due soon. Due today." for the loan that came due', () => {
    const [crossing] = stageCrossings(boneSpec, [{ id: 'b1', values: dracula }], { day: '2026-11-12' }, { day: DAY });
    if (!crossing) throw new Error('no crossing');
    expect(crossingMessage(crossing)).toEqual({ title: 'Dracula', body: `${crossing.stage.label}. Due today.` });
    expect(crossingMessage(crossing).body.toLowerCase()).not.toContain('expire');
    expect(crossingMessage(crossing).body.toLowerCase()).not.toContain('ends');
  });
});
