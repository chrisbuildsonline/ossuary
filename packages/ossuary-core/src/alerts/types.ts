// The state a warnings control can be in.
//   unsupported: this browser has no Notification API
//   blocked:     the user denied permission (only the browser settings can undo that)
//   on:          the user opted in and permission is granted
//   off:         anything else
export type AlertsState = 'unsupported' | 'off' | 'on' | 'blocked';
