// The words for the end of a lifespan, shared by stage alerts and the home line of an app.
// Pure string builders: whole days only. The default words live here; any other word is data from the spec.

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** `ends today`, `ends in 2 days`, `ended 3 days ago` by default; `due today`, `due in 2 days`, `due 3 days ago` with the word "Due". */
export function endWhen(endWord: string | undefined, remainingDays: number): string {
  const word = endWord?.trim().toLowerCase();
  if (!word) {
    if (remainingDays === 0) return 'ends today';
    if (remainingDays === 1) return 'ends tomorrow';
    if (remainingDays > 1) return `ends in ${days(remainingDays)}`;
    if (remainingDays === -1) return 'ended yesterday';
    return `ended ${days(-remainingDays)} ago`;
  }
  if (remainingDays === 0) return `${word} today`;
  if (remainingDays === 1) return `${word} tomorrow`;
  if (remainingDays > 1) return `${word} in ${days(remainingDays)}`;
  if (remainingDays === -1) return `${word} yesterday`;
  return `${word} ${days(-remainingDays)} ago`;
}

export interface EndContext {
  /** The lifespan's label. */
  label: string;
  /** How many lifespans the spec has. */
  lifespanCount: number;
  /** The lifespan's end word, when the spec sets one. */
  endWord?: string | undefined;
  /** The item's title. */
  title: string;
  /** The app's name. */
  appName: string;
}

const norm = (s: string) => s.trim().toLowerCase();
const repeats = (label: string, name: string) => label !== '' && name !== '' && (name.includes(label) || label.includes(name));

/**
 * Whether a line about a lifespan should name it. With several lifespans the label tells them apart, so it is always shown.
 * With one, it is left out when it repeats the item's or the app's name ("Spare gadget: Gadget ends in 3 days"), or when the
 * spec sets an end word, which already says what ends ("Item: due today").
 */
export function showsLabel(c: EndContext): boolean {
  if (c.lifespanCount !== 1) return true;
  const label = norm(c.label);
  if (label === '') return true;
  if (c.endWord !== undefined && c.endWord.trim() !== '') return false;
  return !(repeats(label, norm(c.title)) || repeats(label, norm(c.appName)));
}

/** "Item: due today", or "Item: Window ends in 3 days" when the label is shown. */
export function endLine(c: EndContext, remainingDays: number): string {
  const when = endWhen(c.endWord, remainingDays);
  return `${c.title}: ${showsLabel(c) ? `${c.label} ` : ''}${when}`;
}
