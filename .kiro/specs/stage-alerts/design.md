# Design: stage-alerts

## Overview

A pure function finds stage crossings between two moments. A small runner checks while the page is open and shows notifications. A control in the shell's top bar opts in. Everything is local: no network, no push subscription, no new dependency.

```
packages/ossuary-core/src/alerts/crossings.ts   stageCrossings, nextCheckDelayMs          (pure)
packages/ossuary-core/src/alerts/messages.ts    crossingMessage, summaryMessage, alertsToast (pure)
packages/ossuary-core/src/alerts/memory.ts      read/write of ossuary:<spec id>:alerts
packages/ossuary-core/src/alerts/runner.ts      createAlerts: state, toggle, start, check, stop
packages/ossuary-core/src/alerts/index.ts       exports
packages/ossuary-core/src/ui/elements/oss-alerts.ts   the control
packages/ossuary-core/src/ui/glyphs.ts          + bell
packages/ossuary-core/src/ui/index.ts           exports alerts and OssAlerts
tools/bone-forge/template/src/app.ts            wiring (copied to apps/library-lich/src/app.ts)
apps/pantry-reaper/src/app.ts, apps/warranty-wraith/src/app.ts   wiring
```

The shell already has an `actions` slot left of the theme toggle, so `oss-shell` does not change.

## Components and interfaces

### Crossings

```ts
interface AlertItem { id: string; values: Item }
type SpecSource = BoneSpec | ((item: AlertItem) => BoneSpec | undefined)
interface StageCrossing {
  itemId: string; title: string; lifespanId: string; lifespanLabel: string;
  stage: StageRef; from: StageRef; expiresAt: IsoDay; remainingDays: number; dead: boolean;
}
stageCrossings(source: SpecSource, items: readonly AlertItem[], since: Now, now: Now): StageCrossing[]
nextCheckDelayMs(now: Now, capMs: number): number
```

`stageCrossings` calls the engine's `evaluate` for each item at `since` and at `now`, and compares `stage.index` per lifespan. Stages only move forward as time passes, so a higher index at `now` is a crossing and the stage at `now` is the one to announce, even when several were passed. The first stage has no threshold, so nothing can cross into it. An item that fails to evaluate at either moment is skipped.

**Why a day-based stage changes only at midnight.** The engine selects a stage from whole days left. `nextCheckDelayMs` therefore targets the next local midnight (`(1440 - minuteOfDay)` minutes, plus one second of slack), capped (default 30 minutes). The cap also keeps the page honest after a laptop sleeps, because a timer that was due while asleep fires late, and `visibilitychange` covers the tab coming back.

### Memory

`localStorage["ossuary:<spec id>:alerts"]` holds `{ v: 1, on: boolean, checked?: Now, announced: [itemId, lifespanId, stageId, expiresAt][] }`. `readMemory(storage, specId)` validates the shape by hand and returns the default on anything else. `writeMemory` returns `false` when storage throws. The key follows the existing `ossuary:<spec id>:seen` and `:visited` keys.

### Runner

```ts
type AlertsState = 'unsupported' | 'off' | 'on' | 'blocked'
createAlerts({ spec, specFor?, items, clock, storage?, env?, capMs? }): Alerts
interface Alerts {
  state(): AlertsState
  toggle(): Promise<AlertsState>       // the only place requestPermission is called
  start(): Promise<void>               // idempotent; later calls run one check
  check(): Promise<number>             // how many crossings were announced
  subscribe(fn): () => void
  stop(): void
}
```

- **State** is derived on each call: no `Notification` is `unsupported`; permission `denied` is `blocked`; saved `on` plus permission `granted` is `on`; else `off`.
- **`toggle()`** off to on: if permission is `default`, `await Notification.requestPermission()` is the first thing it does, so it runs inside the press. A `granted` answer saves `{ on: true, checked: now }` and starts. A `denied` answer is `blocked`. Anything else stays `off`. On to off saves `on: false` and stops the timer. It never asks again when `blocked`.
- **A check** runs one at a time (a second call during a run returns the same promise). It reads memory, takes `since = checked ?? now`, runs `stageCrossings`, drops the ones in `announced`, and shows them. All shown: `checked = now`, `announced` gains the keys and loses keys of items that are gone. Any failure: `checked` is not advanced, only the shown keys are added. It then sets the next timer.
- **Catch-up.** The first check of a run, and any check whose gap to `checked` is over twice the cap, is a catch-up. With more than one new crossing it shows one summary. Otherwise each crossing is its own notification. The first check of a run is also when the app was opened, which is when what happened while it was closed gets reported.
- **Showing.** `navigator.serviceWorker.controller` set: `(await serviceWorker.ready).showNotification(title, options)`. Otherwise `new Notification(title, options)`. Options: `body`, `tag`, `data: { specId }`. The service worker has no `notificationclick` handler today, so a click only dismisses it. That is acceptable for this scope and listed under limits.
- **Environment.** `env` has `Notification`, `serviceWorker`, `document`, `setTimer`, `clearTimer`. Each defaults to the browser global at call time, so importing the module in Node touches nothing. A key that is present but `undefined` means "absent" (tests use it for the unsupported case).
- **Items not loaded.** `items()` returns `undefined` until the store has been read. A check then does nothing and, importantly, does not advance `checked`, so catch-up is not lost to an empty list.

### Wording

`crossingMessage` and `summaryMessage` are pure string builders, so they are unit tested with no DOM. Days are plain numbers, no `Date`, no weekday names.

### The control

`<oss-alerts>` takes `alerts` as a property and subscribes. It renders a `<button type="button">` (44px, bell glyph, word) and a `<div class="panel" id=...>` that holds the state in words, the limits line and, when blocked or unsupported, the extra sentence. The button has `aria-describedby` set to the panel. There is no `aria-pressed`, because the visible word is the state and changes with it ("Warn me" to "Warnings on"). When blocked or unsupported, the button is `aria-disabled="true"` and ignores a press.

The panel is positioned under the button (`position: absolute`, `--surface`, `--shadow-3`, `--r-md`) and shows on `:host(:hover)`, `:host(:focus-within)` and after a press (`data-open`). Escape or focus leaving the host closes the pressed state. It is text only and not a live region, because the template app test allows only the toast as a live region. After a press the element dispatches `oss-alerts` with the new state, and the app calls `toast.show(alertsToast(state))`, the channel the design system already uses for "stage changes after user actions".

Known trade-off: on a touch phone the limits line is only visible after the first press, which is after the permission prompt. The button's accessible description carries it before then. A persistent line would need a place in the page flow of every app.

### Wiring

```ts
const alerts = createAlerts({
  spec: boneSpec,
  specFor,                                          // Pantry Reaper only
  items: () => (loaded ? entries.map(({ id, values }) => ({ id, values })) : undefined),
  clock: now,
  storage: deps.storage,
  env: deps.alerts,
});
const control = el('oss-alerts', { slot: 'actions' }); control.alerts = alerts;
control.addEventListener('oss-alerts', (e) => say(alertsToast(e.detail.state)));
// end of reload():  void alerts.start();
// close():          alerts.stop(); store?.close();
```

`loaded` becomes true at the first successful `reload()`.

## Data models

One new local key per spec id. No schema change, no store migration.

## Error handling

- Storage throws on read: the default (off). On write while turning on: stay `off`.
- `showNotification` or `new Notification` throws (for example `new Notification` on a phone browser that only allows the service worker route): the crossing is not marked announced and is tried again on the next check.
- `requestPermission` throws or returns something unexpected: stay `off`.
- A spec or item that does not evaluate: skipped.

## Testing strategy

All with a fake `Notification` (records calls, settable `permission`, counts `requestPermission`), a fake service worker, an in-memory storage, a fixed clock and fake timers passed through `env`. Spec fixtures are the neutral `widget` and `gizmo` ones in `testing/fixtures.ts`. Widget: made `2026-11-04`, kept in the cold, so it ends `2026-11-18` and enters Soon at 7 days left (`2026-11-11`), Urgent at 2 (`2026-11-16`), Gone after (`2026-11-19`).

- `crossings.test.ts`: the table above; several stages skipped gives one; same stage, backwards time and first stage give none; invalid item skipped; per-item spec function; two lifespans (gizmo); fast-check: crossings only ever have a higher stage index, and `stageCrossings(a, b)` then `(b, c)` never loses a stage that `(a, c)` reports.
- `messages.test.ts`: wording for each `<when>`, singular and plural, summary with 1, 3 and 5 items.
- `memory.test.ts`: round trip, bad JSON, wrong shape, throwing storage, pruning.
- `runner.test.ts`: states; no `requestPermission` on create, `start`, `check`; toggle paths (granted, denied, dismissed, blocked, unsupported, off again); no announcement of what happened before opt-in; one notification per crossing while open; no repeat on the next check and after a reload (new runner, same storage); catch-up summary after closure; service worker route versus `new Notification`; failure is retried without repeats; timer set from `nextCheckDelayMs`; visibility; revoke; `stop()` twice; items not loaded.
- `oss-alerts.test.ts`: words per state, no request on connect, a press asks once, hint text and `aria-describedby`, `aria-disabled` states, Escape, the event, the bell glyph, sits in the shell's actions slot.
- App tests (template, Pantry Reaper, Warranty Wraith): the control is in the top bar, asks nothing on load, a press turns it on and the toast says so, a closed-then-reopened app shows the catch-up, and a browser with no Notification shows the unavailable word.

No Playwright is run by the builder. An e2e case, if added, stays beside the existing app specs and is run by the reviewer.

## Decisions and alternatives

- **Check on load, timer, visibility; no background work.** A periodic background sync or a push message would need either an origin that supports it or a server. Both break local-first, so the limit is stated instead.
- **Compare two moments, not store the last stage per item.** The function the brief asked for takes `since` and `now`, stays pure, and survives edits. The cost: an item edited to a worse stage between two days is announced if the app was closed across midnight. The app calls `start()` after every change, which moves `checked` to today, so an edit while open never produces a false crossing.
- **Expiry day in the key.** Moving an item between options that change its date (Pantry Reaper's storage switch) can legitimately cross again.
- **A text hint panel, not a second control or a page banner.** The top bar has room for one 44px button. The panel keeps the limits one line away and out of the page flow.
- **The toast announces, the element does not.** Matches the design system and the existing live-region test.
- **No `aria-pressed`.** The visible word carries the state, as the brief's labels do, and a toggle whose name also changes confuses screen readers.


## Addendum: end words and repeated labels (Requirement 9)

New pure file `packages/ossuary-core/src/alerts/end-text.ts` (exported from `alerts/index.ts` and `ui/index.ts`):

```ts
endWhen(endWord: string | undefined, remainingDays: number): string
showsLabel(c: { label: string; lifespanCount: number; endWord?: string; title: string; appName: string }): boolean
endLine(c: same, remainingDays: number): string      // "Dracula: due today", "Late one: Window ends in 3 days"
```

`StageCrossing` gains optional `endWord` and `hideLabel`, set by `stageCrossings` only when they apply, so the existing `toEqual` tests of crossings keep passing. `crossingMessage` reads them. Nothing else in the runner changes.

**Why "repeats" is containment.** The juror's case was the item "Spare smoke alarm battery" with the label "Smoke alarm battery". Equality would miss it, so the rule is "one contains the other". It applies to single-lifespan specs only: with two lifespans the label tells them apart.

**Why an end word also drops the label.** The juror asked for "Dracula: due today" for Library Lich, whose label "Loan" repeats neither the item nor the app name. A spec that names its end word ("Due") has said what ends, so the label adds nothing on a one-lifespan app. The trade-off: this rule is a little wider than "repeats a name". Pantry Reaper and Warranty Wraith set no end word and keep their words.


## Addendum: the opt-in notification (Requirement 10)

A juror pressed "Warn me", allowed notifications and saw nothing, because the baseline (`checked = now`) means no crossing exists until a stage changes, which can be days away. The control looked dead.

- `crossings.ts` gains `mostUrgent(source, items, now): StageCrossing | undefined`. It evaluates each item at `now`, skips what does not evaluate, and picks the live lifespan (tone not `dead`) with the lowest `remaining.days`; with none live, the dead one with the highest `remaining.days`. It builds the same shape as `stageCrossings` (including `endWord` and `hideLabel`), with `from` set to the stage itself. Both functions share one small builder, so the wording cannot drift.
- `runner.ts`: at the end of the off-to-on path of `toggle()`, after `save` and `await start()`, it calls `announceOptIn()`. That function takes `mostUrgent`, words it with `crossingMessage`, or with no result uses `{ title: alertsToast('on'), body: 'Nothing is due yet.' }`, and shows it through the existing `show()` (service worker route or `new Notification`) with the tag `<spec id>:opt-in`. It writes nothing to memory, so `checked` and `announced` are untouched and the later behaviour is the one already specified. A failed show is ignored.
- Only `toggle()` calls it. `start()`, which every app calls after each reload, never does, so a reload or a second open sends nothing extra.
- Existing runner tests that opened warnings and then asserted "nothing shown" now clear that one notification first; a new test pins it.
- Alternative rejected: send it from the control. The runner owns `show()` and the service-worker route, and the apps then need no change.
