# Tasks: stage-alerts

Rules for every task: write the failing test first, then the least code that makes it pass, then run `bun run test` and `bun run typecheck`, then tick the task. Do not tick a task whose tests fail. Requirement numbers refer to `requirements.md`.

- [x] 1. Spec
  - [x] 1.1 Write `requirements.md`, `design.md` and this file. _Requirements: all_

- [x] 2. Crossings (core, pure)
  - [x] 2.1 Write `packages/ossuary-core/src/alerts/crossings.test.ts` first (stage table at fixed days, several stages skipped, same stage, time going backwards, first stage, invalid item, per-item spec function, two lifespans, fast-check on stage order, `nextCheckDelayMs` cases). Then `crossings.ts` with `stageCrossings` and `nextCheckDelayMs`. _Requirements: 1.1 to 1.7, 7.2, 8.1_

- [x] 3. Wording (core, pure)
  - [x] 3.1 Write `packages/ossuary-core/src/alerts/messages.test.ts` first, then `messages.ts` with `crossingMessage`, `summaryMessage` and `alertsToast`. _Requirements: 2.1, 2.2, 2.3_

- [x] 4. Memory (core)
  - [x] 4.1 Write `packages/ossuary-core/src/alerts/memory.test.ts` first (round trip, missing, bad JSON, wrong shape, throwing storage, key name, pruning), then `memory.ts`. _Requirements: 3.1 to 3.4_

- [x] 5. Runner (core)
  - [x] 5.1 Write the first half of `packages/ossuary-core/src/alerts/runner.test.ts` (state, no permission request on create, start or check, every `toggle()` path, no announcement of what came before the opt-in), then `runner.ts` with the state and `toggle()`. _Requirements: 4.1 to 4.4_
  - [x] 5.2 Add the checking tests (one notification per crossing, no repeat on the next check or after a reload with the same storage, catch-up summary, service worker route versus `new Notification`, failure retried without repeats, timer from `nextCheckDelayMs`, `visibilitychange`, revoke, items not loaded, `stop()` twice, no network), then `start()`, `check()`, `stop()` and the exports in `alerts/index.ts`. _Requirements: 4.5 to 4.11, 8.1_

- [x] 6. The control (core UI)
  - [x] 6.1 Write `packages/ossuary-core/src/ui/elements/oss-alerts.test.ts` first (the words per state, nothing asked on connect, a press asks once, hint text and `aria-describedby`, `aria-disabled` when blocked or unsupported, Escape, the `oss-alerts` event, the `bell` glyph, no live region, sits in the shell's actions slot). Then add the `bell` glyph, `oss-alerts.ts`, and the exports in `ui/index.ts`. _Requirements: 5.1 to 5.6, 2.3_

- [ ] 7. Wire the apps
  - [x] 7.1 Template: write the `tools/bone-forge/template/src/app.test.ts` cases first (control in the top bar, nothing asked on load, a press turns it on and the toast says so, a reopened app announces what crossed while it was closed, unavailable word without the API), then wire `tools/bone-forge/template/src/app.ts`. _Requirements: 6.1 to 6.4_
  - [x] 7.2 Pantry Reaper: the same cases in `apps/pantry-reaper/src/app.test.ts` first, with the per-food spec, then wire `apps/pantry-reaper/src/app.ts`. _Requirements: 6.1 to 6.5_
  - [x] 7.3 Warranty Wraith: the same cases in `apps/warranty-wraith/src/app.test.ts` first, with two lifespans, then wire `apps/warranty-wraith/src/app.ts`. _Requirements: 6.1 to 6.4_
  - [x] 7.4 Copy the template's `app.ts` to `apps/library-lich/src/app.ts`, byte for byte. _Requirements: 6.1_

- [x] 8. Wrap-up
  - [x] 8.1 Run `bun run test`, `bun run typecheck`, `bun run hook:boundary` and `bun run hook:spec`. Fix every failure. Leave e2e and the README, `docs/DEMO.md` and write-up lines (outside the agent's paths) to the reviewer. _Requirements: 7.1, 8.3_


- [x] 9. End words and repeated labels. Test first, see it fail, then code. Run `bun run test` and `bun run typecheck` after each task.
  - [x] 9.1 Write `packages/ossuary-core/src/alerts/end-text.test.ts` first (`endWhen` default and "Due" for 0, 1, 2, -1, -3 days; blank word is the default; `showsLabel` for one lifespan repeating the item title, repeating the app name, an end word set, none of these, and for two lifespans; `endLine` both shapes). Then add `end-text.ts` and export it from `alerts/index.ts` and `ui/index.ts`. _Requirements: 9.2, 9.4, 9.6, 9.7_
  - [x] 9.2 Add cases to `crossings.test.ts` (a crossing carries `endWord` and `hideLabel` only when they apply, and equals the old shape otherwise) and `messages.test.ts` ("Due soon. Loan due in 2 days."; "Soon. Ends in 3 days." with the label left out; the old strings unchanged). Then change `crossings.ts` and `messages.ts`. _Requirements: 9.1, 9.3, 9.5_


- [x] 10. Turning warnings on shows one notification at once. Test first, see it fail, then code. Run `bun run test` and `bun run typecheck`.
  - [x] 10.1 Add `mostUrgent` cases to `packages/ossuary-core/src/alerts/crossings.test.ts` (lowest days among live lifespans, a dead item ignored while a live one exists, all dead gives the most recently dead, none or invalid gives undefined, per-item spec function, two lifespans, `endWord` and `hideLabel` carried). Then add `mostUrgent` to `crossings.ts`. _Requirements: 10.2, 10.6_
  - [x] 10.2 Add cases to `runner.test.ts` (one notification on a granted prompt and when already granted, worded with stage label and end word, tag `<spec id>:opt-in`; none when dismissed, denied, unsaved or turned off; none from `start()`, `check()` or a reload; the "Warnings on" / "Nothing is due yet." message with no items or items not loaded; `announced` and `checked` unchanged; later crossings, catch-up and no repeats unchanged; a failed show leaves the state `on`; the service worker route). Update the existing tests that expect nothing shown right after the opt-in. Then change `runner.ts`. _Requirements: 10.1 to 10.5, 8.1_
