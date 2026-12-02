// The words of a stage alert. Pure string builders: whole days only, no weekday or month names.
import type { StageCrossing } from './crossings';
import type { AlertsState } from './types';

export interface AlertMessage {
  title: string;
  body: string;
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

function when(remainingDays: number): string {
  if (remainingDays === 0) return 'ends today';
  if (remainingDays === 1) return 'ends tomorrow';
  if (remainingDays > 1) return `ends in ${days(remainingDays)}`;
  if (remainingDays === -1) return 'ended yesterday';
  return `ended ${days(-remainingDays)} ago`;
}

/** One crossing: the item as the title, then "<stage>. <lifespan> <when>." */
export function crossingMessage(c: StageCrossing): AlertMessage {
  return { title: c.title || c.lifespanLabel, body: `${c.stage.label}. ${c.lifespanLabel} ${when(c.remainingDays)}.` };
}

const LISTED = 3;

/** Several crossings found after the app was closed: one notification that names the first few. */
export function summaryMessage(appName: string, crossings: readonly StageCrossing[]): AlertMessage {
  const n = crossings.length;
  const listed = crossings.slice(0, LISTED).map((c) => `${c.title || c.lifespanLabel} (${c.stage.label})`);
  const rest = n - LISTED;
  return {
    title: `${appName}: ${n} ${n === 1 ? 'thing' : 'things'} changed while you were away`,
    body: rest > 0 ? `${listed.join(', ')} and ${rest} more` : listed.join(', '),
  };
}

/** The toast sentence after a press on the control, so the change is announced through the toast. */
export function alertsToast(state: AlertsState): string {
  switch (state) {
    case 'on':
      return 'Warnings on';
    case 'off':
      return 'Warnings off';
    case 'blocked':
      return 'Warnings are blocked in browser settings';
    case 'unsupported':
      return 'Notifications are not available in this browser';
  }
}
