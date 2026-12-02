// Stage alerts: opt-in browser notifications for stage crossings, while an app is open. Local only.
export { type AlertItem, type SpecSource, type StageCrossing, mostUrgent, nextCheckDelayMs, stageCrossings } from './crossings';
export { type AlertMessage, alertsToast, crossingMessage, summaryMessage } from './messages';
export { type EndContext, endLine, endWhen, showsLabel } from './end-text';
export { type AlertsMemory, alertsKey } from './memory';
export {
  type AlertEnv,
  type Alerts,
  type AlertsOptions,
  DEFAULT_CAP_MS,
  type DocumentLike,
  type NotificationCtor,
  type ServiceWorkerLike,
  createAlerts,
} from './runner';
export type { AlertsState } from './types';
