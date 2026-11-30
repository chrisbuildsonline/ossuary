# Tasks: summon-an-app

Rules for every task: write the failing test first where code is involved, then the code, and keep the whole suite green before the next task. Requirement numbers refer to `requirements.md`.

- [ ] 1. Shared boundary function
  - [ ] 1.1 Test first in `scripts/boundary-rules.test.ts` (clean files, an app import, `Date` and a DOM name in a pure layer, a domain word in any file, the word in a comment, and equal to `checkBoundary(core)` on the real core). Then add `scripts/boundary-rules.ts` with `checkBoundaryFiles(files, words)` and no `node:` import. _Requirements: 6.2, 11.2_
  - [ ] 1.2 Make `scripts/check-boundary.ts` read the files and call it. Keep the signature, output and exit code. `check-boundary.test.ts` and `bun run hook:boundary` stay green. _Requirements: 6.3, 11.2_

- [ ] 2. Spec builder
  - [ ] 2.1 Test first in `apps/launcher/src/summon/build-spec.test.ts` (every preset valid; id slugs and reserved ids; 1 to 4 lifespans; the four units; stage scaling and falling thresholds, with fast-check; determinism; an issue for each bad input; every palette and motif). Then add `presets.ts` and `build-spec.ts`. _Requirements: 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 11.1_

- [ ] 3. The checks
  - [ ] 3.1 Test first in `checks.test.ts` (each check passes for every preset; the engine check fails on a broken spec; the boundary check fails on a doctored source map; the mention count is 0 for every preset and nonzero for a doctored source). Then add `checks.ts` and `core-sources.ts` (the raw core text through `import.meta.glob`). _Requirements: 6.1, 6.4, 6.5, 6.6, 6.7_

- [ ] 4. The template takes a spec
  - [ ] 4.1 Test first in `tools/bone-forge/template/src/app.test.ts` (a passed spec shows its name, labels and add label; adding an item lists it; two mounts stay apart; no spec still uses `bone.json`). Then add `spec?` to `AppDeps` and move the module-level spec state into `mountApp`. Leave `main.ts`, `spec.ts` and `bone.json` as they are. _Requirements: 8.1, 8.2, 8.3, 11.3_
  - [ ] 4.2 Copy the template's `app.ts` to `apps/library-lich/src/app.ts` and run both app suites and the bone-forge `template.test.ts` and `files.test.ts`. _Requirements: 8.4_

- [ ] 5. Hourglass interaction
  - [ ] 5.1 Test first in `oss-decay` and `motifs` tests (grains on hover and `idle`, none for `dead`; the first-load drain; a press turns the glass, replays the drain and changes no value; reduced motion draws it still; `aria-hidden`, no tab stop). Then update `hourglass.ts` and `oss-decay.ts` with tokens only. Check the candle and ghost snapshots are unchanged. _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 11.4_
  - [ ] 5.2 Add the Library Lich cases to its e2e (the drain on first load, a press on the detail glass, reduced motion) and add the hourglass states to the gallery. _Requirements: 10.1, 10.2, 10.3, 10.5_

- [ ] 6. Saved specs and the summoned page
  - [ ] 6.1 Test first in `saved.test.ts` and `summoned.test.ts` (write and read back; an invalid or missing spec gives the error note and no mount; blocked storage keeps the spec in memory; `?app=` picks the spec; the template mounts with it). Then add `saved.ts`, `summoned.ts` and `summoned.html`. _Requirements: 7.1, 7.2, 7.3, 7.4, 7.8_

- [ ] 7. The summon page
  - [ ] 7.1 Test first in `summon.test.ts` (default valid state; chips fill the form; 1 to 4 lifespans with add and remove; errors with `aria-describedby` and a disabled pill; live JSON and the validation status; the download is `bone.json`; one primary pill). Then add `summon.html`, `summon.ts` and its styles with tokens only. _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 4.1, 4.2, 4.3, 4.4, 7.7, 9.1, 9.2_
  - [ ] 7.2 Test first in `ritual.test.ts` (order of the steps; a failing check stops the list and leaves the form editable; the iframe `src` and focus at the end; reduced motion shows the end state at once; the list is `role="status"` and the bones are `aria-hidden`). Then add `ritual.ts` and wire it to the page. _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 7.1, 7.6, 9.4, 9.5_

- [ ] 8. Launcher entry, build and offline
  - [ ] 8.1 Check that the PWA plugin can write `summoned-sw.js` with the scope `./summoned.html`. If not, add a small launcher-only plugin that writes it from the bundle. Test first in `build.test.ts` (the three pages are built and linked relatively; `dist/` still has no `sw.js` or manifest at its root; `summoned-sw.js` precaches exactly the files `summoned.html` loads; `index.html` and `summon.html` do not register a worker). _Requirements: 7.5, 11.7_
  - [ ] 8.2 Test first in `page.test.ts` and the launcher e2e (the pill reads "Raise a new app" and links to `summon.html`; the remix guide is a quiet link in a new tab; one primary pill). Then change `page.ts`. _Requirements: 1.1, 1.2, 1.3, 11.7_

- [ ] 9. End-to-end
  - [ ] 9.1 Add `apps/launcher/e2e/summon.spec.ts`: from the launcher to "Raise a new app", pick Passport, see "Valid bone spec", raise it, see the three checks tick, add an item in the frame, reload and see it, open its own tab, go offline and reload it. Screenshots at 1440 and 390 to `docs/screenshots`. One column and no horizontal scroll at 390. _Requirements: 5.2, 7.1, 7.2, 7.4, 7.5, 7.6, 9.2, 11.5_
  - [ ] 9.2 Add the reduced-motion run, the network guard (no request leaves the machine) and axe at 1440 and 390, in the crypt and in light, in the form state, mid-ritual and with the app running. Add a keyboard-only run of the whole flow. _Requirements: 5.5, 7.4, 9.3, 9.4, 9.5, 11.6_

- [ ] 10. Docs and wrap-up
  - [ ] 10.1 Add a "Summon an app" paragraph and the two screenshots to `README.md`, and one line to `docs/REMIX.md` that the launcher can make a `bone.json` to feed `bun run bone-forge`. The docs test stays green. _Requirements: 7.7_
  - [ ] 10.2 Run the full gate: `bun run test`, `bun run typecheck`, `bun run e2e`, `bun run hook:boundary` and `bun run hook:spec`. Fix every failure before closing the spec. _Requirements: 11.8_
