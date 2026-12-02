# Tasks: summon-an-app

Rules for every task: write the failing test first where code is involved, then the code, and keep the whole suite green before the next task. Requirement numbers refer to `requirements.md`.

Build order: 1 to 6, then 11 (the effects that 7 and 8.2 use), then 7 and 8, then 12 (the hero, which needs the page from 8.2), then 9, then 10 with 10.2 last.

- [x] 1. Shared boundary function
  - [x] 1.1 Test first in `scripts/boundary-rules.test.ts` (clean files, an app import, `Date` and a DOM name in a pure layer, a domain word in any file, the word in a comment, and equal to `checkBoundary(core)` on the real core). Then add `scripts/boundary-rules.ts` with `checkBoundaryFiles(files, words)` and no `node:` import. _Requirements: 6.2, 11.2_
  - [x] 1.2 Make `scripts/check-boundary.ts` read the files and call it. Keep the signature, output and exit code. `check-boundary.test.ts` and `bun run hook:boundary` stay green. _Requirements: 6.3, 11.2_

- [x] 2. Spec builder
  - [x] 2.1 Test first in `apps/launcher/src/summon/build-spec.test.ts` (every preset valid; id slugs and reserved ids; 1 to 4 lifespans; the four units; stage scaling and falling thresholds, with fast-check; determinism; an issue for each bad input; every palette and motif). Then add `presets.ts` and `build-spec.ts`. _Requirements: 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 11.1_

- [x] 3. The checks
  - [x] 3.1 Test first in `checks.test.ts` (each check passes for every preset; the engine check fails on a broken spec; the boundary check fails on a doctored source map; the mention count is 0 for every preset and nonzero for a doctored source). Then add `checks.ts` and `core-sources.ts` (the raw core text through `import.meta.glob`). _Requirements: 6.1, 6.4, 6.5, 6.6, 6.7_

- [x] 4. The template takes a spec
  - [x] 4.1 Test first in `tools/bone-forge/template/src/app.test.ts` (a passed spec shows its name, labels and add label; adding an item lists it; two mounts stay apart; no spec still uses `bone.json`). Then add `spec?` to `AppDeps` and move the module-level spec state into `mountApp`. Leave `main.ts`, `spec.ts` and `bone.json` as they are. _Requirements: 8.1, 8.2, 8.3, 11.3_
  - [x] 4.2 Copy the template's `app.ts` to `apps/library-lich/src/app.ts` and run both app suites and the bone-forge `template.test.ts` and `files.test.ts`. _Requirements: 8.4_

- [x] 5. Hourglass interaction
  - [x] 5.1 Test first in `oss-decay` and `motifs` tests (grains on hover and `idle`, none for `dead`; the first-load drain; a press turns the glass, replays the drain and changes no value; reduced motion draws it still; `aria-hidden`, no tab stop). Then update `hourglass.ts` and `oss-decay.ts` with tokens only. Check the candle and ghost snapshots are unchanged. _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 11.4_
  - [x] 5.2 Add the Library Lich cases to its e2e (the drain on first load, a press on the detail glass, reduced motion) and add the hourglass states to the gallery. _Requirements: 10.1, 10.2, 10.3, 10.5_

- [x] 6. Saved specs and the summoned page
  - [x] 6.1 Test first in `saved.test.ts` and `summoned.test.ts` (write and read back; an invalid or missing spec gives the error note and no mount; blocked storage keeps the spec in memory; `?app=` picks the spec; the template mounts with it). Then add `saved.ts`, `summoned.ts` and `summoned.html`. _Requirements: 7.1, 7.2, 7.3, 7.4, 7.8_

- [x] 11. Ported effects (core). Each sub-task starts with its unit test, which fails first. Each ported file starts with the Magic UI credit comment. Port to plain TypeScript and CSS, with no new dependency and no domain word, tokens only.
  - [x] 11.1 Add `effects/motion.ts` (`reducedMotion()`, `isCrypt()`, `onModeChange`), `effects/effects.css` and `effects/index.ts`, and `effects/credits.test.ts` (every ported `.ts` starts with the credit comment of 12.1; no domain word, no colour literal in `effects/`). The credits test fails until each effect below exists. _Requirements: 12.1, 12.2, 12.10, 12.12_
  - [x] 11.2 `border-beam.ts` (Magic UI BorderBeam). Test first: the layer follows the box radius, is `aria-hidden`, draws nothing under reduced motion, and `stop()` removes the layer. _Requirements: 12.3, 12.10, 12.11, 12.12_
  - [x] 11.3 `shimmer.ts` (Magic UI ShimmerButton). Test first: the sweep layer sits behind the label, is `aria-hidden`, is absent under reduced motion, `stop()` cleans up, and the brightest frame keeps the label at 4.5:1 or better in both modes. _Requirements: 12.4, 12.10, 12.11, 12.12_
  - [x] 11.4 `beam.ts` (Magic UI AnimatedBeam). Test first: `beamPath` with `auto` anchors on both axes, a straight and a curved case, and end points on the element edges; `createBeam` recomputes on a resize of the container, of either element and of the window; under reduced motion only the still path is drawn; `stop()` disconnects every observer. _Requirements: 12.5, 12.10, 12.11, 12.12_
  - [x] 11.5 `ticker.ts` (Magic UI NumberTicker, as `<oss-ticker>`). Test first: `springEase` (0 at 0, 1 at 1, the clamped value never above the final one); the hidden text is the final value from the first frame; the digits are `aria-hidden`; the last text is the exact value; reduced motion shows it at once; `oss-ticker-end` fires once. _Requirements: 12.6, 12.10, 12.11, 12.12_
  - [x] 11.6 `blur-fade.ts` (Magic UI BlurFade). Test first: stagger delays from `delay + index * step`; `fill: backwards`, so content is visible without the animation; no animation under reduced motion; `stop()` cancels the animations. _Requirements: 12.7, 12.10, 12.11, 12.12_
  - [x] 11.7 `spotlight.ts` (Magic UI MagicCard) and `dust.ts` (Magic UI Particles). Test first, spotlight: the layer follows a mouse pointer and ignores touch, is `aria-hidden` and below the text, none under reduced motion. Test first, dust: `seedDust` never returns more than 60 specks and is deterministic for an rng; `stepDust` stays in bounds; the loop pauses when the tab is hidden and resumes; the canvas has `pointer-events: none` and `aria-hidden`; it is removed in light mode and made again in the crypt; nothing is drawn under reduced motion; `stop()` cancels the frame request. _Requirements: 12.8, 12.9, 12.10, 12.11, 12.12_
  - [x] 11.8 Add the Effects section to `design/DESIGN.md` with the Magic UI credit (MIT), the table of effects, the crypt-only dust rule, the exception to "cards never fade in" (page chrome only) and the note that beams and sweeps are light, not art. Add the gallery states for each effect (`bun run dev:gallery`) and a gallery e2e case for reduced motion. _Requirements: 12.1, 12.2, 12.11_

- [x] 7. The summon page
  - [x] 7.1 Test first in `summon.test.ts` (default valid state; chips fill the form; 1 to 4 lifespans with add and remove; errors with `aria-describedby` and a disabled pill; live JSON and the validation status; the download is `bone.json`; one primary pill). Then add `summon.html`, `summon.ts` and its styles with tokens only. _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 4.1, 4.2, 4.3, 4.4, 7.7, 9.1, 9.2, 12.4, 12.7, 12.9_
    Effects used: `blur-fade` on the three panels, `dust` behind the page, `shimmer` on "Raise it".
  - [x] 7.2 Test first in `ritual.test.ts` (order of the steps; a failing check stops the list and leaves the form editable; the iframe `src` and focus at the end; reduced motion shows the end state at once; the list is `role="status"` and the bones are `aria-hidden`). Then add `ritual.ts` and wire it to the page. _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 7.1, 7.6, 9.4, 9.5, 12.3, 12.5, 12.6_
    Effects used: `border-beam` on the frame while the ritual runs (stopped when the app starts), `beam` from the JSON panel to the frame while the bones fly, `ticker` for the file count in check 2 and the days left in check 3.

- [x] 8. Launcher entry, build and offline
  - [x] 8.1 Check that the PWA plugin can write `summoned-sw.js` with the scope `./summoned.html`. If not, add a small launcher-only plugin that writes it from the bundle. Test first in `build.test.ts` (the three pages are built and linked relatively; `dist/` still has no `sw.js` or manifest at its root; `summoned-sw.js` precaches exactly the files `summoned.html` loads; `index.html` and `summon.html` do not register a worker). _Requirements: 7.5, 11.7_
  - [x] 8.2 Test first in `page.test.ts` and the launcher e2e (the pill reads "Raise a new app" and links to `summon.html`; the remix guide is a quiet link in a new tab; one primary pill). Then change `page.ts`. _Requirements: 1.1, 1.2, 1.3, 11.7, 12.4, 12.7, 12.8, 12.9_
    Effects used: `shimmer` on the "Raise a new app" pill, `spotlight` on the three app cards, `blur-fade` on the intro and the cards, `dust` behind the launcher.

- [x] 12. The launcher hero and the stakes line. The hero test and the e2e cases are written first.
  - [x] 12.1 Test first in `apps/launcher/src/hero.test.ts` (the lede holds the stakes line as plain text and keeps the headline and the bone spec sentence; a `bone.json` chip with the caption "One spec, three apps"; three `aria-hidden` beams, each ending on its own card; one primary pill; the still end state under reduced motion and in light). Then add `hero.ts`, call it from `page.ts` and update `launcher.css`: the chip over the apps column at 900 px and wider, a left rail on a phone, the phone card at `min-height: 96px`. _Requirements: 12.5, 13.1, 13.2, 13.4, 13.5_
  - [x] 12.2 Add launcher e2e cases (`apps/launcher/e2e`) at 1440x900 and 390x844: the headline, the stakes line, the chip, the three cards and the "Raise a new app" pill are all inside the viewport without scrolling; each beam's end point is within the box of its card, also after a resize; no horizontal scroll at 390; axe is clean in the crypt and in light; the reduced-motion run shows still beams. Save screenshots `docs/screenshots/launcher-hero-1440.png` and `docs/screenshots/launcher-hero-390.png`. _Requirements: 13.3, 13.4, 13.5, 13.6, 11.5_

- [x] 9. End-to-end
  - [x] 9.1 Add `apps/launcher/e2e/summon.spec.ts`: from the launcher to "Raise a new app", pick Passport, see "Valid bone spec", raise it, see the three checks tick, add an item in the frame, reload and see it, open its own tab, go offline and reload it. Screenshots at 1440 and 390 to `docs/screenshots`. One column and no horizontal scroll at 390. _Requirements: 5.2, 7.1, 7.2, 7.4, 7.5, 7.6, 9.2, 11.5_
  - [x] 9.2 Add the reduced-motion run, the network guard (no request leaves the machine) and axe at 1440 and 390, in the crypt and in light, in the form state, mid-ritual and with the app running. Add a keyboard-only run of the whole flow. _Requirements: 5.5, 7.4, 9.3, 9.4, 9.5, 11.6_

- [x] 10. Docs and wrap-up
  - [x] 10.1 Add a "Summon an app" paragraph and the two screenshots to `README.md`, and one line to `docs/REMIX.md` that the launcher can make a `bone.json` to feed `bun run bone-forge`. Add a credit line to `README.md` for the effects ported from Magic UI (MIT). The docs test stays green. _Requirements: 7.7, 12.1_
  - [x] 10.2 Run the full gate: `bun run test`, `bun run typecheck`, `bun run e2e`, `bun run hook:boundary` and `bun run hook:spec`. Fix every failure before closing the spec. _Requirements: 11.8, 12.12, 13.6_

- [x] 13. Honest mention count. Test first, see it fail, then code. After each of tasks 13 to 17 run `bun run test` and `bun run typecheck`.
  - [x] 13.1 Test first in `apps/launcher/src/summon/checks.test.ts` (a spec named "Domain name" counts no words and gives "No distinctive words to look for"; generic words are ignored; "Passport" still counts; all four presets count 0; a doctored source with a distinctive word counts above 0) and in `ritual.test.ts` (the mention line has a tick glyph at 0, a neutral glyph and plain words above 0, never the alert glyph). Then change `checks.ts` and `ritual.ts`. _Requirements: 14.1, 14.2, 14.3, 14.4, 18.1, 18.3_

- [x] 14. Custom names
  - [x] 14.1 Test first in `build-spec.test.ts` (one lifespan: "Start date"; several: "Start of <label>"; never "started on"; the first stage is "Active" with id `fresh` and tone `fresh`; every preset stays valid and the Sourdough preset reads "Discard") and in `summon.test.ts` (typing in the name clears the pressed chip; pressing a chip presses it; label 1 follows the name until edited; a preset with a different first label does not follow; "Add a lifespan" gives "Renewal", "Reminder", "Grace period" in order, skips a used one, never "Lifespan 2"). Then change `build-spec.ts`, `presets.ts` and `summon.ts`. _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 18.1, 18.3_

- [x] 15. Samples
  - [x] 15.1 Test first in `apps/launcher/src/summon/samples.test.ts` (3 items for every preset, with one to four lifespans and every unit; the stages are the first, the last before `dead` and `dead`; every required field is filled; deterministic for the same `today`; two `today` values shift the dates) and in `summoned.test.ts` (the mount receives `samples`, it returns `buildSamples` for the day, and every sample passes `validateItem` for every preset). Then add `samples.ts` and pass it from `summoned.ts`. _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 18.1, 18.3_

- [x] 16. Ritual on desktop
  - [x] 16.1 Test first in `ritual.test.ts` (at a desktop width the frame is scrolled into view, smooth, and `auto` under reduced motion; each bone is at least 40px and its keyframes scale up to 1.25 or more before settling to 1; the ritual still keeps to 4 seconds; reduced motion draws no bones). Then change `ritual.ts` and `summon.css`. _Requirements: 17.1, 17.2, 17.3, 17.4, 18.3_

- [x] 17. E2E expectations and gate
  - [x] 17.1 Update `apps/launcher/e2e/summon.spec.ts` where it asserts an old label (mention line, stage or field labels, "Lifespan 2", "Fresh"). List each edit in the summary. Do not run Playwright. _Requirements: 18.1, 18.2_
  - [x] 17.2 Run `bun run test`, `bun run typecheck`, `bun run hook:boundary` and `bun run hook:spec`. _Requirements: 18.3_

- [x] 18. Mention count and the boundary tick. Test first, see it fail, then code. After each of tasks 18 to 24 run `bun run test` and `bun run typecheck`.
  - [x] 18.1 Test first in `apps/launcher/src/summon/checks.test.ts` ("Smoke alarm battery" and "Fire extinguisher" count 0 over the real core sources; `MOTIF_ART` holds exactly `src/ui/motifs/`, `src/ui/elements/oss-decay.ts` and `*.test.ts`; a doctored `src/ui/a.ts` with "smoke" still counts; a doctored file under `src/ui/motifs/` with the word does not count but `checkBoundary` still reports a domain word placed there). Then change `checks.ts` with the reason in a comment. _Requirements: 19.1, 19.2, 19.3, 19.4, 26.1, 26.3_
  - [x] 18.2 Test first in `ritual.test.ts` (count 0: boundary row `data-state="ok"` with the tick; count above 0: `data-state="notice"`, the neutral glyph on the row and the sub line, never the alert glyph, and the words "Reported, not a failure."; the ritual still succeeds). Then change `ritual.ts` and `summon.css`. Update the existing nonzero-count test that expected `ok`. _Requirements: 19.5, 19.6, 26.1_

- [x] 19. Typed names
  - [x] 19.1 Test first in `build-spec.test.ts` (the title field label is "Name" for every preset and for a typed name; the empty copy and add label still use the name) and in `summon.test.ts` (typing a name after the Passport chip sets row 1 to 1 year; a length the visitor edited is kept; pressing a chip restores the preset's length and un-touches it; only row 1 changes; the amount input keeps focus). Then change `build-spec.ts` and `summon.ts`. _Requirements: 20.1, 20.2, 20.3, 20.4, 26.1_

- [x] 20. Samples named for the app
  - [x] 20.1 Test first in `samples.test.ts` (`sampleNames`: "Passport" gives "My passport", "Spare passport", "Old passport"; "TV" stays "My TV"; a 64-character name stays within 80; the three items carry those names; the stages and fields of 16.2 and 16.3 still hold) and in `summoned.test.ts` (the samples the mount receives use the app's name). Replace the old test that expected the generic names. Then change `samples.ts`. _Requirements: 21.1, 21.2, 21.3, 26.1_

- [x] 21. Stage thresholds that fit
  - [x] 21.1 Test first in `build-spec.test.ts` (a 10-year lifespan has `soon` at 90 and `urgent` at 7; a 1-year lifespan 90 and 7; a 7-day lifespan 2 and 1; a 1-day lifespan keeps only `soon`; and a fast-check property over amounts 1 to 999 and the four units: `soon <= 90`, `urgent <= 7`, both `>= 1`, thresholds strictly fall, the last stage is `dead`). Update the earlier stage-scaling test that asserted 25% and 7%. Check `samples.test.ts` still passes for every unit. Then change `build-spec.ts`. _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 26.1_

- [x] 22. Bones stay in the frame
  - [x] 22.1 Test first in `ritual.test.ts` (`clipToFrame` for a page box and a frame box gives the exact `inset()` string; a frame at the page's edges gives zeros; at the `flying` step `parts.bones.style.clipPath` starts with `inset(`; after the ritual and on a second raise it is cleared; reduced motion sets none). Then change `ritual.ts`. _Requirements: 23.1, 23.2, 23.3, 26.1_

- [x] 23. The raise bar hides nothing
  - [x] 23.1 Test first in `summon.test.ts` (read `summon.css` as text: `position: sticky` appears for `.raise` only inside a `max-width: 899px` block; at 900 px and wider `.raise` has no background and no negative margin) and add an e2e case to `apps/launcher/e2e/summon.spec.ts` at 1440x900 that hit-tests the centre of every motif and palette choice after scrolling it into view and expects the element at that point to be inside the choice. Then change `summon.css`. _Requirements: 24.1, 24.2, 24.3, 26.2_

- [x] 24. A word for the end
  - [x] 24.1 Test first in `packages/ossuary-core/src/schema/lifespans.test.ts` (an `endWord` of 1 to 24 characters parses; an empty or 25-character word is rejected with `path: message`; absent is fine) and `engine/evaluate.test.ts` (the evaluation carries `endWord` when set and has no such key when not set), and the existing `json-schema.test.ts` (the checked-in schema lists `endWord`). Then change `schema/lifespans.ts`, `engine/evaluate.ts` and `bone-spec.schema.json`. _Requirements: 25.1, 25.2, 25.5_
  - [x] 24.2 Test first in `ui/countdown.test.ts` (`endClause` with the default and with "Due" for future, today and past; the accessible name "Loan: due in 20 days, Monday 16 November."; unchanged strings for the default), `ui/elements/sheet-trace.test.ts` (the sheet preview "Due in 4 days · Wed 18 Nov" and the trace total "Due Wed 18 Nov") and a `ui/elements/lifespan-banner.test.ts` case. Then change `countdown.ts`, `preview.ts` and `oss-trace.ts`. No domain word enters the core. _Requirements: 25.3, 25.4, 25.5_
  - [x] 24.3 Test first in a new `apps/library-lich/src/end-word.test.ts` (Library Lich's own file, so the files scaffolded from the template stay as they are: the spec's loan lifespan has `endWord` "Due", its evaluation has it, and its sentences read "due in" and "due N days ago", never "expires"), and in `apps/launcher/src/summon/build-spec.test.ts`, which already reads every `bone.json` (Pantry Reaper, Warranty Wraith, the template and every preset set none). Then set `"endWord": "Due"` in `apps/library-lich/bone.json`. Update `apps/library-lich/e2e/library-lich.spec.ts` where it reads "expires in". _Requirements: 25.6, 25.7, 26.2_

- [x] 25. E2E expectations and gate
  - [x] 25.1 Update `apps/launcher/e2e/summon.spec.ts` and `apps/library-lich/e2e/library-lich.spec.ts` where they assert the old behaviour (the title field label, the sample names, the stage thresholds, the "Expires" wording). List each edit in the summary. Do not run Playwright. _Requirements: 26.1, 26.2_
  - [x] 25.2 Run `bun run test`, `bun run typecheck`, `bun run hook:boundary` and `bun run hook:spec`. Note any failure that is only in the files of the `stage-alerts` work. _Requirements: 26.3_

- [x] 26. A fourth app from the launcher. Test first, see it fail, then code. Run `bun run test` and `bun run typecheck` after it.
  - [x] 26.1 Test first in `apps/launcher/src/summon/params.test.ts` (`cleanName` trims, drops control characters and cuts to 60; `summonUrl('')` and `summonUrl('   ')` are `summon.html`; `summonUrl('Smoke alarm & co')` is `summon.html?name=Smoke%20alarm%20%26%20co&raise=1`; `readSummonParams` round-trips what `summonUrl` writes, returns nothing for a blank or missing name, reads `raise` as true only for `1`, ignores other parameters; fast-check: the round trip holds for any string that `cleanName` leaves unchanged and non-blank), in `page.test.ts` (one `form.raise-box` with the label "Name a thing that expires" tied to the field by `for` and `id`, `maxlength` 60, the button `Raise it` of type submit is the only `.pill`, the quiet remix link stays; a typed name navigates to `summon.html?name=...&raise=1`, a blank one to `summon.html`; Enter in the field submits; shimmer is on the button with effects; `launcher.css` and `page.ts` hold no colour literal), in `hero.test.ts` (the pill assertions use `button.pill`) and in `summon.test.ts` (`initial` name fills the field as typed: no chip pressed, label 1 equals the name, length 1 year; `raise: true` with a valid spec calls `raise` once after load; an invalid name, for example `launcher`, shows the field error and does not raise; no `raise` only fills; `stop()` before the timer cancels it; `startSummon` reads `location.search` and clears the query). Then add `params.ts`, change `page.ts`, `launcher.css`, `summon.ts`. _Requirements: 27.1 to 27.9_
  - [x] 26.2 Update the launcher e2e: `hero.spec.ts` and `launcher.spec.ts` for the button and the box, `summon.spec.ts` for the new way in, and add one case: type a name on the launcher, press "Raise it" and land on the running app. List every edit in the summary. Do not run Playwright. _Requirements: 27.7, 27.9_


- [x] 26. The pill never covers a tab. Test first, see it fail, then code. After each of tasks 26 to 29 run `bun run test` and `bun run typecheck`.
  - [x] 26.1 Test first in `packages/ossuary-core/src/ui/elements/narrow-pill.test.ts` (the phone block of `OssShell.styles` fixes `.primary` to 160px with a `max-width`; the button's text is in a `.label` span with `text-overflow: ellipsis` and `min-width: 0`; a long label keeps its full text as the button's text and has no `aria-label`; a short label and the other variants are unchanged). Then change `oss-shell.ts` and `oss-button.ts`. _Requirements: 27.1, 27.2, 27.3, 27.4_

- [x] 27. The sample strip follows the samples
  - [x] 27.1 Test first in `packages/ossuary-core/src/ui/first-visit.test.ts` (seeding writes the ids under `ossuary:<id>:samples`; `readSampleIds` round trip, missing, bad JSON, wrong shape, throwing storage; `forgetSampleIds`; a later visit adds nothing). Then change `first-visit.ts` and export both functions from `ui/index.ts`. _Requirements: 28.1, 28.2, 28.5_
  - [x] 27.2 Test first in `tools/bone-forge/template/src/app.test.ts` (a second mount on the same storage and store shows the sample note; clearing removes the samples and the note and a third mount shows none; items the visitor added never bring the note). Then change the template's `app.ts`. _Requirements: 28.3, 28.4, 28.5_

- [x] 28. End words and repeated labels in the template
  - [x] 28.1 Test first in `tools/bone-forge/template/src/app.test.ts` (an app with `endWord: "Due"` reads "Dracula: due today, Frankenstein: due in 2 days." and "2 due this week"; no end word keeps "Late one: Window ends in 3 days."; a one-lifespan label that repeats the item name is left out). Then change the template's `app.ts`. _Requirements: 29.1, 29.2, 29.3_
  - [x] 28.2 Copy the template's `app.ts` to `apps/library-lich/src/app.ts`, byte for byte, and add the cases of 28.1 to `apps/library-lich/src/end-word.test.ts`. _Requirements: 29.4_

- [ ] 29. E2E expectations and gate
  - [x] 29.1 Update `apps/library-lich/e2e/library-lich.spec.ts` (home text) and add a 390 px case that a long add label does not cover the Import tab, in `apps/library-lich/e2e/library-lich.spec.ts`. List each edit in the summary. Do not run Playwright. _Requirements: 30.1_
  - [ ] 29.2 Run `bun run test`, `bun run typecheck`, `bun run hook:boundary` and `bun run hook:spec`. _Requirements: 30.2_
