import { describe, expect, it } from 'vitest';
import { alertsToast, crossingMessage, summaryMessage } from './messages';
import type { StageCrossing } from './crossings';

const stage = (id: string, label: string, index: number, tone: StageCrossing['stage']['tone'] = 'soon') => ({ id, label, tone, index });

const crossing = (over: Partial<StageCrossing> = {}): StageCrossing => ({
  itemId: 'w1',
  title: 'Blue widget',
  lifespanId: 'main',
  lifespanLabel: 'Use by',
  stage: stage('soon', 'Soon', 1),
  from: stage('ok', 'Fresh', 0, 'fresh'),
  expiresAt: '2026-11-18',
  remainingDays: 7,
  dead: false,
  ...over,
});

describe('crossingMessage', () => {
  it('titles the notification with the item and says the stage and when it ends', () => {
    expect(crossingMessage(crossing())).toEqual({ title: 'Blue widget', body: 'Soon. Use by ends in 7 days.' });
  });

  it('words each distance in days', () => {
    const body = (remainingDays: number, dead = false) => crossingMessage(crossing({ remainingDays, dead, stage: stage('x', 'Stage', 2) })).body;
    expect(body(0)).toBe('Stage. Use by ends today.');
    expect(body(1)).toBe('Stage. Use by ends tomorrow.');
    expect(body(2)).toBe('Stage. Use by ends in 2 days.');
    expect(body(-1, true)).toBe('Stage. Use by ended yesterday.');
    expect(body(-3, true)).toBe('Stage. Use by ended 3 days ago.');
  });

  it('uses the lifespan label when the item has no title', () => {
    expect(crossingMessage(crossing({ title: '' })).title).toBe('Use by');
  });

  it('words the clause with the spec end word', () => {
    const c = crossing({ endWord: 'Due', lifespanLabel: 'Loan', stage: stage('soon', 'Due soon', 1) });
    expect(crossingMessage(c).body).toBe('Due soon. Loan due in 7 days.');
    expect(crossingMessage({ ...c, remainingDays: 0 }).body).toBe('Due soon. Loan due today.');
    expect(crossingMessage({ ...c, remainingDays: -3, dead: true }).body).toBe('Due soon. Loan due 3 days ago.');
  });

  it('leaves the label out, and starts the clause with a capital, when the crossing says to', () => {
    expect(crossingMessage(crossing({ hideLabel: true, remainingDays: 3 })).body).toBe('Soon. Ends in 3 days.');
    expect(crossingMessage(crossing({ hideLabel: true, endWord: 'Due', remainingDays: 0, stage: stage('soon', 'Due soon', 1) })).body).toBe('Due soon. Due today.');
  });
});

describe('summaryMessage', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => crossing({ itemId: `w${i}`, title: `Item ${i + 1}`, stage: stage('s', i % 2 ? 'Gone' : 'Soon', 1) }));

  it('says one thing in the singular', () => {
    expect(summaryMessage('Widget Tracker', many(1))).toEqual({ title: 'Widget Tracker: 1 thing changed while you were away', body: 'Item 1 (Soon)' });
  });

  it('lists up to three items, with the stage of each', () => {
    expect(summaryMessage('Widget Tracker', many(3))).toEqual({
      title: 'Widget Tracker: 3 things changed while you were away',
      body: 'Item 1 (Soon), Item 2 (Gone), Item 3 (Soon)',
    });
  });

  it('counts the rest after three', () => {
    expect(summaryMessage('Widget Tracker', many(5)).body).toBe('Item 1 (Soon), Item 2 (Gone), Item 3 (Soon) and 2 more');
    expect(summaryMessage('Widget Tracker', many(4)).body).toBe('Item 1 (Soon), Item 2 (Gone), Item 3 (Soon) and 1 more');
  });
});

describe('alertsToast', () => {
  it('has one plain sentence per state', () => {
    expect(alertsToast('on')).toBe('Warnings on');
    expect(alertsToast('off')).toBe('Warnings off');
    expect(alertsToast('blocked')).toBe('Warnings are blocked in browser settings');
    expect(alertsToast('unsupported')).toBe('Notifications are not available in this browser');
  });
});
