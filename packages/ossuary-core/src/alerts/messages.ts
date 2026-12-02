// The words of a stage alert. Pure string builders: whole days only, no weekday or month names.
import type { StageCrossing } from './crossings';
import { endWhen } from './end-text';
import type { AlertsState } from './types';

export interface AlertMessage {
  title: string;
  body: string;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One crossing: the item as the title, then "<stage>. <lifespan> <when>." (the lifespan is left out when it adds nothing). */
export function crossingMessage(c: StageCrossing): AlertMessage {
  const when = endWhen(c.endWord, c.remainingDays);
  const clause = c.hideLabel ? capital(when) : `${c.lifespanLabel} ${when}`;
  return { title: c.title || c.lifespanLabel, body: `${c.stage.label}. ${clause}.` };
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
