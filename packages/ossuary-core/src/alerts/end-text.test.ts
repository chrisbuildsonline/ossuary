import { describe, expect, it } from 'vitest';
import { endLine, endWhen, showsLabel } from './end-text';

describe('endWhen', () => {
  it('keeps the default words when the spec sets no end word', () => {
    expect(endWhen(undefined, 0)).toBe('ends today');
    expect(endWhen(undefined, 1)).toBe('ends tomorrow');
    expect(endWhen(undefined, 2)).toBe('ends in 2 days');
    expect(endWhen(undefined, -1)).toBe('ended yesterday');
    expect(endWhen(undefined, -3)).toBe('ended 3 days ago');
    expect(endWhen('   ', 2)).toBe('ends in 2 days');
  });

  it('uses the spec word, trimmed and in lower case', () => {
    expect(endWhen('Due', 0)).toBe('due today');
    expect(endWhen(' Due ', 1)).toBe('due tomorrow');
    expect(endWhen('Due', 2)).toBe('due in 2 days');
    expect(endWhen('Due', -1)).toBe('due yesterday');
    expect(endWhen('Due', -3)).toBe('due 3 days ago');
  });
});

describe('showsLabel', () => {
  const base = { label: 'Window', lifespanCount: 1, title: 'Late one', appName: 'Widget Tracker' };

  it('shows the label when nothing repeats and no end word is set', () => {
    expect(showsLabel(base)).toBe(true);
  });

  it('leaves it out when the only lifespan repeats the item title, either way round', () => {
    expect(showsLabel({ ...base, label: 'Smoke alarm battery', title: 'Spare smoke alarm battery' })).toBe(false);
    expect(showsLabel({ ...base, label: 'Spare smoke alarm battery', title: 'Smoke alarm battery' })).toBe(false);
  });

  it('leaves it out when it repeats the app name, ignoring case and spaces', () => {
    expect(showsLabel({ ...base, label: ' smoke ALARM battery ', appName: 'Smoke alarm battery' })).toBe(false);
  });

  it('leaves it out when the spec sets an end word and has one lifespan', () => {
    expect(showsLabel({ ...base, label: 'Loan', endWord: 'Due' })).toBe(false);
  });

  it('always shows it with several lifespans', () => {
    expect(showsLabel({ ...base, lifespanCount: 2, label: 'Smoke alarm battery', title: 'Smoke alarm battery', endWord: 'Due' })).toBe(true);
  });

  it('does not treat an empty name as a repeat', () => {
    expect(showsLabel({ ...base, title: '', appName: '' })).toBe(true);
    expect(showsLabel({ ...base, label: '  ' })).toBe(true);
  });
});

describe('endLine', () => {
  const ctx = { label: 'Window', lifespanCount: 1, title: 'Late one', appName: 'Widget Tracker' };

  it('keeps the label and the default words as before', () => {
    expect(endLine(ctx, 3)).toBe('Late one: Window ends in 3 days');
    expect(endLine(ctx, 0)).toBe('Late one: Window ends today');
  });

  it('uses the end word and drops the label', () => {
    expect(endLine({ ...ctx, title: 'Dracula', label: 'Loan', endWord: 'Due' }, 0)).toBe('Dracula: due today');
    expect(endLine({ ...ctx, title: 'Frankenstein', label: 'Loan', endWord: 'Due' }, 2)).toBe('Frankenstein: due in 2 days');
  });

  it('leaves out a repeated name', () => {
    expect(endLine({ ...ctx, title: 'Spare smoke alarm battery', label: 'Smoke alarm battery' }, 3)).toBe('Spare smoke alarm battery: ends in 3 days');
  });
});
