# Requirements: stage-alerts

## Introduction

Opt-in stage alerts through the browser Notification API. Today only the calendar export warns the user. This feature adds a second, local-only warning: while an app is open (in a tab or as an installed app window), it shows a notification when an item enters a stage with a threshold, or dies. When the app has been closed, the next open announces what crossed in the meantime.

**Honest limits.** There is no push server, no push subscription and no background sync. Nothing fires while the app is closed. The next open catches up. For a warning while the app is closed, the user adds the item to their calendar ("Add to calendar"). The UI says this next to the control, and this spec says it too.

The logic is generic and lives in `packages/ossuary-core`, with no domain words. The apps only pass their spec, their items and their clock. All three apps (Pantry Reaper, Warranty Wraith and the bone-forge template, whose `app.ts` is copied to Library Lich) get it, so summoned apps get it too.

## Requirement 1: Stage crossings (core, pure)

**User story:** As an app author, I want to know which items crossed into a new stage between two moments, without the core knowing what the items are.

### Acceptance criteria

1.1 THE SYSTEM SHALL export a pure function `stageCrossings(source, items, since, now)` from `packages/ossuary-core/src/alerts/crossings.ts`. `source` is a bone spec, or a function from an item to its bone spec (for an app whose items each have their own spec). `items` is a list of `{ id, values }`. `since` and `now` are engine `Now` values.

1.2 WHEN the stage of a lifespan at `now` has a higher index than its stage at `since`, THE SYSTEM SHALL return one crossing for that item and lifespan, holding the item id, its title, the lifespan id and label, the new stage, the earlier stage, the expiry day, the days remaining at `now` and whether the new stage is the dead stage.

1.3 WHEN several stages were passed between `since` and `now`, THE SYSTEM SHALL return one crossing for that lifespan, for the stage it is in at `now`.

1.4 WHEN the stage is the same, lower, or `now` is not after `since`, THE SYSTEM SHALL return no crossing for that lifespan. An item that is already in its first stage at `now` never produces a crossing, because the first stage has no threshold.

1.5 IF an item does not evaluate (invalid values, a missing date, no spec for it), THEN THE SYSTEM SHALL skip it and SHALL NOT throw.

1.6 THE SYSTEM SHALL return crossings in item order, then lifespan order, and SHALL NOT read the clock. The same inputs give the same output in every time zone.

1.7 THE SYSTEM SHALL export a pure function `nextCheckDelayMs(now, capMs)` that returns the milliseconds until the next local midnight (the only moment a day-based stage can change) plus one second, never less than one second and never more than `capMs`. WHEN `now` has no `minuteOfDay`, it returns `capMs`.

## Requirement 2: Wording (core, pure)

**User story:** As a user, I want a notification that tells me what changed in a few plain words.

### Acceptance criteria

2.1 THE SYSTEM SHALL export `crossingMessage(crossing)` returning `{ title, body }`. The title is the item title. The body is `<stage label>. <lifespan label> <when>.`, where `<when>` is `ends today`, `ends tomorrow`, `ends in N days`, `ended yesterday` or `ended N days ago`.

2.2 THE SYSTEM SHALL export `summaryMessage(appName, crossings)` returning `{ title, body }`. The title is `<appName>: N things changed while you were away` (`1 thing` for one). The body lists up to three items as `<title> (<stage label>)` joined by `, `, then `and N more` when there are more.

2.3 THE SYSTEM SHALL export `alertsToast(state)`, the sentence the app shows in its toast after a press (`Warnings on`, `Warnings off`, `Warnings are blocked in browser settings`, `Notifications are not available in this browser`), so a state change is announced through the toast and not through a new live region.

## Requirement 3: Memory (core)

**User story:** As a user, I want nothing announced twice, and my choice remembered on this device.

### Acceptance criteria

3.1 THE SYSTEM SHALL keep, per spec id, one JSON value in `localStorage["ossuary:<spec id>:alerts"]`: `{ v: 1, on, checked?, announced }`, where `checked` is the `Now` of the last check that finished and `announced` lists the crossings already shown, each as `[item id, lifespan id, stage id, expiry day]`.

3.2 THE SYSTEM SHALL read an unreadable, wrong-shape or missing value as "off, nothing announced", and SHALL NOT throw when storage throws.

3.3 WHEN a check finishes, THE SYSTEM SHALL drop `announced` entries whose item no longer exists, so the list stays as small as the item list.

3.4 THE SYSTEM SHALL include the expiry day in the key of a crossing, so an item whose date moved and that crosses again is announced again.

## Requirement 4: Runner (core)

**User story:** As a user who turned warnings on, I want the app to tell me when something crosses, while it is open, and to catch up when I come back.

### Acceptance criteria

4.1 THE SYSTEM SHALL export `createAlerts(options)` from `packages/ossuary-core/src/alerts/runner.ts`. Its options hold the spec (for the id and name), an optional per-item spec function, `items()` (a list, or `undefined` while items are not loaded), `clock()` returning a `Now`, an optional storage, an optional environment (`Notification`, `serviceWorker`, `document`, timer functions) for tests, and an optional cap in milliseconds (default 30 minutes).

4.2 THE SYSTEM SHALL report a state of `unsupported` (no Notification API), `blocked` (permission denied), `on` (the user opted in and permission is granted) or `off`.

4.3 THE SYSTEM SHALL NOT call `Notification.requestPermission` on creation, on `start()` or on `check()`. It SHALL call it only inside `toggle()`, which the control calls from a press.

4.4 WHEN `toggle()` turns warnings on, THE SYSTEM SHALL ask for permission only if it is `default`, save `on` with `checked` set to now (so nothing from before the opt-in is announced), and start checking. WHEN permission is dismissed (`default` after the prompt), it stays `off`. WHEN it is denied, the state becomes `blocked`. WHEN the state is `unsupported` or `blocked`, `toggle()` does nothing and does not call `requestPermission`. WHEN the state is `on`, `toggle()` turns warnings off and stops the timer.

4.5 WHILE the state is `on`, THE SYSTEM SHALL check once when started (the load check, only after `items()` is a list), once when the page becomes visible (`visibilitychange`), once when `check()` is called (the app calls it after its items change), and on a timer set to `nextCheckDelayMs(now, cap)` after each check.

4.6 WHEN a check finds crossings that are not yet in `announced`, THE SYSTEM SHALL show one notification per crossing, with the tag `<spec id>:<item id>:<lifespan id>` so a later stage replaces an earlier one.

4.7 WHEN the load check, or a check more than twice the cap after the previous one, finds more than one new crossing, THE SYSTEM SHALL show one summary notification instead, tagged `<spec id>:summary`.

4.8 THE SYSTEM SHALL show a notification through `registration.showNotification` when a service worker controls the page, and through `new Notification` otherwise.

4.9 WHEN showing a notification fails, THE SYSTEM SHALL NOT mark that crossing as announced and SHALL NOT advance `checked`, so a later check tries again without repeating the ones that were shown.

4.10 IF permission is revoked while the app is open, THEN THE SYSTEM SHALL report `blocked` on the next check, stop the timer and tell its subscribers.

4.11 THE SYSTEM SHALL make no network request and create no push subscription. `stop()` removes the timer and the listener and is safe to call twice.

## Requirement 5: The control (core UI)

**User story:** As a user, I want one clear switch for warnings that tells me where it stands and what it cannot do.

### Acceptance criteria

5.1 THE SYSTEM SHALL provide `<oss-alerts>` in `packages/ossuary-core/src/ui/elements/oss-alerts.ts`, placed in the shell's `actions` slot, left of the theme toggle. It is a 44px button with a bell glyph and, from 900px up, a visible word: `Warn me` (off), `Warnings on` (on), `Warnings blocked` (blocked), `Warnings unavailable` (unsupported). Below 900px the word is visually hidden and stays the accessible name.

5.2 THE SYSTEM SHALL NOT ask for permission when the element is created or shown. A press is the only trigger.

5.3 WHEN the state is `blocked`, THE SYSTEM SHALL show the words `Blocked in browser settings.` in the hint. WHEN it is `unsupported`, it SHALL show `This browser has no notifications.` and a press does nothing. In both states the button has `aria-disabled="true"` and stays focusable.

5.4 THE SYSTEM SHALL show a hint panel with the state in words and one line of limits: `Works while the app is open in a tab or an app window. When it is closed nothing is sent, and the next open catches up. For a warning while it is closed, use Add to calendar.` The panel is described by `aria-describedby`, appears on hover, on focus within and after a press, and closes on Escape or when focus leaves. It is not a live region.

5.5 WHEN the state changes after a press, THE SYSTEM SHALL dispatch a bubbling `oss-alerts` event with the new state, for the app to announce through its toast.

5.6 THE SYSTEM SHALL use design tokens only (no hard-coded colour, radius or duration), keep the target at 44x44px, show the focus ring, add no motion, and add a `bell` glyph to the core glyph set.

## Requirement 6: Wiring in the apps

**User story:** As a user of any of the apps, I want the same switch and the same behaviour.

### Acceptance criteria

6.1 THE SYSTEM SHALL mount `<oss-alerts slot="actions">` in the shell of `tools/bone-forge/template/src/app.ts`, `apps/pantry-reaper/src/app.ts` and `apps/warranty-wraith/src/app.ts`, and `apps/library-lich/src/app.ts` SHALL be a byte-for-byte copy of the template's.

6.2 THE SYSTEM SHALL call `alerts.start()` after each successful reload of the item list, and `alerts.stop()` from the app's `close()`.

6.3 THE SYSTEM SHALL show the `alertsToast` sentence in the toast when a press changes the state.

6.4 THE SYSTEM SHALL let tests pass an `AppDeps.alerts` environment, and by default use the real browser. In a browser without the Notification API the control says so and nothing else changes.

6.5 THE SYSTEM SHALL evaluate each Pantry Reaper item against its own food spec, through the per-item spec function.

## Requirement 7: Constraints

7.1 THE SYSTEM SHALL keep `packages/ossuary-core` free of domain words, add no dependency and edit no `package.json`.

7.2 THE SYSTEM SHALL keep the engine, schema and ics layers unchanged. Nothing in `alerts/` calls `Date.now()` or `new Date()`; the clock comes in as `clock()`.

7.3 THE SYSTEM SHALL work with reduced motion unchanged (the feature has no motion).

## Requirement 8: Tests

8.1 Unit tests use a fake `Notification` class, a fake service worker, a fake storage and a fixed clock. No test uses the real clock, the network or a real timer.

8.2 THE SYSTEM SHALL have unit tests for every acceptance criterion above that is behaviour, in the files named in `tasks.md`.

8.3 THE SYSTEM SHALL pass `bun run test`, `bun run typecheck`, `bun run hook:boundary` and `bun run hook:spec` before the spec is closed. The reviewer runs e2e.


## Requirement 9: Alert wording follows the lifespan's end word and never repeats a name

**User story:** As a Library Lich user, I want "Due in 2 days", not "ends in 2 days". As someone who typed "Smoke alarm battery", I do not want to read "Spare smoke alarm battery: Smoke alarm battery ends in 3 days."

A third juror found both in raised apps. This requirement amends 2.1 and 2.2. The same pure functions also word the home line of the bone-forge template app (summon-an-app, Requirement 29), so notifications and the list text cannot drift apart.

### Acceptance criteria

9.1 THE SYSTEM SHALL carry the lifespan's optional `endWord` (summon-an-app 25) on a crossing as `endWord`, and a boolean `hideLabel` when the label is left out (9.4). Each key SHALL be present only when set, so a crossing of a spec without an end word is unchanged.

9.2 THE SYSTEM SHALL export a pure `endWhen(endWord, remainingDays)`. WHEN `endWord` is absent or blank it SHALL return exactly today's words: `ends today`, `ends tomorrow`, `ends in N days`, `ended yesterday`, `ended N days ago`. WHEN it is set, it SHALL return the word trimmed and in lower case, then `today`, `tomorrow`, `in N days`, `yesterday` or `N days ago` ("due today", "due in 2 days", "due 3 days ago"). It SHALL use "day" for 1.

9.3 THE SYSTEM SHALL word the body of `crossingMessage` as `<stage label>. <lifespan label> <endWhen>.`, using `endWord` from the crossing, so Library Lich reads "Due soon. Loan due in 2 days.". The title, the summary message and every other string stay as they are.

9.4 THE SYSTEM SHALL export a pure `showsLabel({ label, lifespanCount, endWord, title, appName })`. It SHALL return `false` only when the spec has exactly one lifespan and either (a) the label repeats the item title or the app name, meaning that, compared case-insensitively and trimmed, one contains the other and neither is empty, or (b) the spec sets an `endWord`, because the end word already says what ends ("Dracula: due today"). It SHALL return `true` in every other case, so apps that set no end word and whose label does not repeat a name (Pantry Reaper's "Best by", Warranty Wraith's two lifespans) keep their words.

9.5 WHEN `showsLabel` is `false`, `crossingMessage` SHALL leave the label out and start the clause with a capital letter: "Soon. Ends in 3 days." and "Due soon. Due today.". `stageCrossings` SHALL set `hideLabel` from `showsLabel`, using the item's title, the spec's name and the number of lifespans.

9.6 THE SYSTEM SHALL export a pure `endLine(context, remainingDays)` returning `<title>: <label> <endWhen>` or, when `showsLabel` is `false`, `<title>: <endWhen>`, for the home line of an app.

9.7 THE SYSTEM SHALL keep these functions free of domain words and of `Date`. The default words stay in the core; any other word is data from the spec.

9.8 THE SYSTEM SHALL keep `apps/library-lich/src/app.ts` a byte-for-byte copy of the template's `app.ts`. Pantry Reaper and Warranty Wraith keep their own wording and their tests unchanged.


## Requirement 10: Turning warnings on shows one notification at once

**User story:** As someone who pressed "Warn me" and allowed notifications, I want to see one real notification straight away, so I know warnings work. A fourth juror pressed it, granted permission and saw nothing, because nothing had crossed a stage yet.

This requirement amends 4.4. The opt-in baseline stays, so nothing from before the opt-in is announced as a crossing. The opt-in notification is a separate, one-off message.

### Acceptance criteria

10.1 WHEN `toggle()` turns warnings on and permission is granted (just now or already), THE SYSTEM SHALL show exactly one notification, once the choice is saved and checking has started. It SHALL NOT show it when permission is dismissed or denied, when the choice cannot be saved, or when `toggle()` turns warnings off. `start()`, `check()` and a reload do not show it.

10.2 WHEN at least one item has a lifespan that is not in its dead stage, THE SYSTEM SHALL show the message of the most urgent live one: the item and lifespan with the fewest days remaining among all lifespans not yet dead (ties go to item order, then lifespan order). IF every lifespan is dead, THEN it SHALL use the most recently dead one (the highest days remaining, closest to zero). Items that do not evaluate are skipped.

10.3 THE SYSTEM SHALL word that notification with `crossingMessage`, so it uses the item's title, the stage label and the lifespan's end word like every other alert (for Library Lich: "Dracula", "Due soon. Due today."). Its tag SHALL be `<spec id>:opt-in`, so a repeated opt-in replaces it.

10.4 WHEN there are no items (or they are not loaded, or none evaluates), THE SYSTEM SHALL show one notification titled `Warnings on` (the words of `alertsToast('on')`) with the body `Nothing is due yet.`, tagged `<spec id>:opt-in`.

10.5 THE SYSTEM SHALL NOT record the opt-in notification in `announced` and SHALL NOT change `checked`, so afterwards the behaviour is unchanged: one notification per later stage change, catch-up on the next open, nothing repeated. IF showing it fails, THEN the state is still `on` and nothing else changes.

10.6 THE SYSTEM SHALL provide the choice of item as a pure function `mostUrgent(source, items, now)` in `crossings.ts`, returning a `StageCrossing` (with `from` equal to `stage`) or `undefined`. It SHALL stay free of domain words and of `Date`.
