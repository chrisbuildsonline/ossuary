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
