# Requirements: summon-an-app

## Introduction

The launcher is the first page a judge opens. This feature lets a visitor raise a new countdown app from it in under a minute: name a thing that expires, set its lifespans, pick a motif and a palette, and watch a bone spec become a running app. The page shows the spec, validates it live with `parseBoneSpec` (the check behind bone-forge's `validate_spec`), runs the core boundary rules in the browser, and then runs the real, unchanged bone-forge template app in a frame. Nothing is uploaded. The same change gives the hourglass motif its own interaction, for Library Lich. The core stays free of domain words. The launcher gains pages and logic, not new dependencies.

## Requirement 1: Entry from the launcher

**User story:** As a judge, I want one obvious way from the gallery to making my own app.

### Acceptance criteria

1.1 THE SYSTEM SHALL label the launcher's one primary pill "Raise a new app" and link it to `summon.html`, in the same tab.

1.2 THE SYSTEM SHALL keep the link to the remix guide as a quiet link ("How remixing works") that opens in a new tab, and SHALL NOT show a second primary pill on the launcher.

1.3 THE SYSTEM SHALL keep the three app cards and the page headline as they are. The lede gains the stakes line and the first screen gains the hero visual, both specified in Requirement 13, which amends this criterion.

## Requirement 2: The summon form

**User story:** As a visitor, I want to describe my thing in plain words and get an app without writing JSON.

### Acceptance criteria

2.1 THE SYSTEM SHALL ask for the name of a thing that expires, in a text field with a visible label.

2.2 THE SYSTEM SHALL offer preset chips: Passport, Gym pass, Sourdough starter and Car inspection. WHEN a chip is activated, THE SYSTEM SHALL fill the name and the lifespans from the preset and leave the motif and palette as chosen.

2.3 THE SYSTEM SHALL let the visitor set 1 to 4 lifespans, each with a label, an amount (a whole number from 1 to 999) and a unit (days, weeks, months or years). It SHALL offer "Add a lifespan" up to 4 and a remove control down to 1.

2.4 THE SYSTEM SHALL let the visitor pick one motif (candle, ghost or hourglass) and one of four palettes, each shown as a swatch with a visible name. Each palette SHALL be the theme of an existing app or of the launcher, so every palette is known to pass the contrast check in both modes.

2.5 THE SYSTEM SHALL start with a valid default (a preset, a motif and a palette selected), so "Raise it" is enabled on first load.

2.6 IF the name is empty, or a lifespan has no label, or an amount is outside 1 to 999, THEN THE SYSTEM SHALL show the reason next to the field with `aria-describedby`, and SHALL disable "Raise it".

2.7 THE SYSTEM SHALL have exactly one primary pill on the page, "Raise it".

## Requirement 3: The spec builder

**User story:** As a developer, I want one pure function from form input to bone spec, so the page and the tests agree.

### Acceptance criteria

3.1 THE SYSTEM SHALL provide `buildSpec(input)` in the launcher. It SHALL be pure and deterministic, use no `Date`, DOM or storage, and return `{ spec, issues }`.

3.2 THE SYSTEM SHALL set the spec `id` to a slug of the name (lower case, a to z, digits and `-`, starting with a letter, at most 40 characters). IF the name has no usable letters or digits, THEN THE SYSTEM SHALL use `thing`.

3.3 THE SYSTEM SHALL reject an id equal to the folder of a built-in app, or to the launcher's own storage names, with an issue that asks for a different name. It SHALL do this so a summoned app never shares a database with Pantry Reaper, Warranty Wraith or Library Lich.

3.4 THE SYSTEM SHALL build an entity with a required `name` text field, labelled with the name as typed, as `titleField`, and one required date field per lifespan, labelled "Started on" for one lifespan and "<label> started on" for more.

3.5 THE SYSTEM SHALL build one lifespan per input lifespan, with a `duration` base of the given amount and unit (`day`, `week`, `month` or `year`), its `startField`, a slug id unique within the spec, and no rules.

3.6 THE SYSTEM SHALL scale the stages to the duration in days (a week is 7, a month 30, a year 365): the first stage has no threshold, `soon` enters at the larger of 1 and 25% of the duration rounded up, `urgent` at the larger of 1 and 7% rounded up, and the last stage is `dead` with no threshold. THE SYSTEM SHALL drop a middle stage whose threshold is not strictly below the one before it, so every lifespan has at least two stages and thresholds always fall.

3.7 THE SYSTEM SHALL write the theme from the chosen palette (accent, accent ink, accent tint, canvas, display font) and the chosen motif, and the copy (empty-state text and the add button label) from the name.

3.8 THE SYSTEM SHALL return the same spec for the same input, and SHALL validate its output with `parseBoneSpec`, returning every problem as `path: message` in `issues`.

3.9 IF the input has 0 or more than 4 lifespans, a blank label, a non-integer amount or an unknown unit, motif or palette, THEN THE SYSTEM SHALL return an issue for each and no spec.

## Requirement 4: Live JSON and validation

**User story:** As a visitor, I want to see the spec my choices make, and know it is valid.

### Acceptance criteria

4.1 WHEN any input changes, THE SYSTEM SHALL rebuild the spec and show it as formatted JSON, without a page reload.

4.2 THE SYSTEM SHALL validate the spec with `parseBoneSpec` on every change and show "Valid bone spec" with a glyph, or each issue as `path: message`, in a region with `role="status"`.

4.3 THE SYSTEM SHALL show the JSON as selectable text in a labelled region that can be scrolled with the keyboard.

4.4 THE SYSTEM SHALL offer "Download bone.json", which saves the spec as `bone.json` and works with `bun run bone-forge`.

## Requirement 5: The ritual

**User story:** As a judge, I want the moment the app appears to be memorable and to explain itself.

### Acceptance criteria

5.1 WHEN "Raise it" is pressed with a valid spec, THE SYSTEM SHALL play the ritual: bones fly out of the JSON and snap into an app frame made of a top bar, a headline, cards and a pill.

5.2 AFTER the frame is built, THE SYSTEM SHALL tick three checks in order: "The spec is valid", "The core boundary holds" and "The engine counted a first item". Each SHALL show a glyph and its words, and SHALL tick only after its check has passed.

5.3 IF a check fails, THEN THE SYSTEM SHALL stop the ritual at that check, mark it failed with the reason in words and a glyph, keep the form editable and not start the app.

5.4 THE SYSTEM SHALL finish the ritual in no more than 4 seconds, and SHALL keep the form and the JSON visible or reachable during it.

5.5 WHERE `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL show the finished frame and the three checks at once, with no movement.

5.6 THE SYSTEM SHALL carry every meaning in words, so the ritual is understood with no animation and by a screen reader. The bones are decorative (`aria-hidden`). The three checks SHALL be a list with `role="status"`.

## Requirement 6: The checks

**User story:** As a judge, I want the checks to be real, not painted.

### Acceptance criteria

6.1 THE SYSTEM SHALL run the check "The spec is valid" with `parseBoneSpec`, the same function bone-forge's `validate_spec` uses.

6.2 THE SYSTEM SHALL move the boundary rules of `scripts/check-boundary.ts` into a pure function, `checkBoundaryFiles(files, words)`, that takes a map of relative path to source text and the word list and returns the same problem strings as today. It SHALL use no `node:` module, no `Date` and no DOM.

6.3 THE SYSTEM SHALL make `scripts/check-boundary.ts` read the core files from disk and call `checkBoundaryFiles`, with the same output, exit code and message as before. `checkBoundary(coreDir)` SHALL keep its signature.

6.4 THE SYSTEM SHALL run "The core boundary holds" in the browser: it SHALL call `checkBoundaryFiles` over the sources of `packages/ossuary-core` bundled into the launcher at build time (as raw text) and over the domain word list. It SHALL tick only when the result is empty and show the number of core files it checked.

6.5 THE SYSTEM SHALL also count the core files that mention the new app's own words (the words of its name and lifespan labels, 3 letters or more, case-insensitive) and show "N core files mention <words>". The count SHALL be reported, not a failure, and SHALL be 0 for every preset.

6.6 THE SYSTEM SHALL run "The engine counted a first item" with `evaluate` on an item started today, built from the spec, and show the first lifespan as its label and days left (for example "Passport: 3652 days left"). IF `evaluate` returns an error, THEN the check SHALL fail with that error.

6.7 THE SYSTEM SHALL bundle the core sources as text only for these checks, and SHALL NOT upload, fetch or send them anywhere.

## Requirement 7: The real app runs in the frame

**User story:** As a visitor, I want to use the app I just made, not a mock.

### Acceptance criteria

7.1 WHEN the ritual ends, THE SYSTEM SHALL save the spec in `localStorage` under `ossuary:summoned:<id>` and load `summoned.html?app=<id>` in an iframe inside the frame, with a title that names the app.

7.2 THE SYSTEM SHALL build `summoned.html` from the unchanged bone-forge template app: its `mountApp` receives the spec read from `localStorage`. The frame SHALL show the same screens as a scaffolded app: empty state, add sheet, list, detail with the trace, Add to calendar, import, backup and undo.

7.3 THE SYSTEM SHALL validate the stored spec with `parseBoneSpec` before mounting. IF it is missing or invalid, THEN `summoned.html` SHALL show an error note ("This app could not be found on this device") with a link to `summon.html`, and SHALL NOT mount.

7.4 THE SYSTEM SHALL store the items of a summoned app in IndexedDB on this device, keyed by the spec id, and SHALL make no network request from the page or its worker, after load.

7.5 THE SYSTEM SHALL work offline after the first visit, with a service worker registered by `summoned.html`. The worker SHALL be scoped to `summoned.html` only, so the launcher and `summon.html` stay without a worker.

7.6 THE SYSTEM SHALL offer "Open in its own tab", a link to `summoned.html?app=<id>` that opens in a new tab and shows the same app and the same items.

7.7 THE SYSTEM SHALL keep "Download bone.json" next to the frame, with a line that names the command: `bun run bone-forge`.

7.8 THE SYSTEM SHALL keep a second summon from losing the first: each id has its own spec and its own items. Raising the same name again SHALL reuse the id and replace only the stored spec, after saying so in the checks list ("Replaced the app saved under this name").

## Requirement 8: The template takes a spec

**User story:** As a developer, I want the template app to run any valid spec, so the same code serves a scaffolded app and a summoned one.

### Acceptance criteria

8.1 THE SYSTEM SHALL add an optional `spec` to the template's `AppDeps`. WHEN absent, `mountApp` SHALL use `bone.json` exactly as today.

8.2 THE SYSTEM SHALL read the spec from `deps` in every function of `app.ts`, with no module-level state that depends on `bone.json` (the lifespan labels and the new-item prefill included), so two mounts with different specs do not share anything.

8.3 THE SYSTEM SHALL leave the template's `main.ts`, `spec.ts` and `bone.json` unchanged, and SHALL keep every word in `app.ts` free of domain words.

8.4 THE SYSTEM SHALL keep `apps/library-lich/src/app.ts` identical to the template's, as it was scaffolded from it, and SHALL keep the other files of that app as they are.

## Requirement 9: Layout, accessibility and motion

**User story:** As a visitor on any device, I want the page to be clear and usable.

### Acceptance criteria

9.1 THE SYSTEM SHALL follow `design/DESIGN.md` on `summon.html` and `summoned.html`: the crypt by default, the mode toggle, tokens only, one primary pill, status as a word and a glyph, targets of at least 44x44 px, a visible focus ring.

9.2 THE SYSTEM SHALL show the form, the JSON and the frame side by side at 900 px and wider, and in one column at 390 px with no horizontal scroll, in the order form, ritual and frame, then JSON.

9.3 THE SYSTEM SHALL pass axe with no violation at 1440 px and 390 px, in the crypt and in light, in the form state, mid-ritual (reduced motion) and with the app running.

9.4 THE SYSTEM SHALL let the whole flow be done with the keyboard, and move focus to the frame's heading when the app starts.

9.5 WHERE `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL animate nothing on either page.

9.6 THE SYSTEM SHALL use the core's own wording rules: no domain words in core, plain words in the launcher, and no bats, skulls or other props.

## Requirement 10: The hourglass interaction

**User story:** As a Library Lich user, I want the hourglass to feel like sand.

### Acceptance criteria

10.1 WHILE an hourglass `oss-decay` is hovered or `idle` (the detail screen), THE SYSTEM SHALL show grains falling through the neck, in a loop.

10.2 ON the first render of a list with items, THE SYSTEM SHALL drain the sand of each hourglass from full to its fraction, with the same timing and stagger as the candle burn-down.

10.3 WHEN the glass is pressed (pointer or touch), THE SYSTEM SHALL turn it over (180 degrees) and replay the drain from full, once per press. The press SHALL NOT change any number, stage or stored data.

10.4 THE SYSTEM SHALL keep the glass `aria-hidden`, out of the tab order and without a role. Its meaning stays in the number, unit and stage pill, so nothing depends on the pointer.

10.5 WHERE `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL draw the hourglass still at its fraction: no falling grains, no drain, no turn.

10.6 THE SYSTEM SHALL implement this in `ossuary-core` with tokens only and no domain words, and leave the candle and ghost motifs unchanged.

10.7 THE SYSTEM SHALL keep the `dead` hourglass on its side and the sand of a dead glass unmoving.

## Requirement 11: Tests and gate

**User story:** As a judge, I want each behaviour covered by a test that failed first.

### Acceptance criteria

11.1 THE SYSTEM SHALL have unit tests, written first, for the spec builder: every preset builds a valid spec, the id slug rules and reserved ids, 1 to 4 lifespans, units, stage scaling with falling thresholds, determinism, and an issue for each kind of bad input.

11.2 THE SYSTEM SHALL have unit tests, written first, for `checkBoundaryFiles` (clean files, an app import, `Date` and a DOM name in a pure layer, a domain word, a file with the word in a comment) and for `scripts/check-boundary.ts` giving the same results as before on the real core.

11.3 THE SYSTEM SHALL have unit tests, written first, for the template app with a passed spec: it mounts with a spec that is not `bone.json`, uses its name, labels and add label, adds an item, and keeps two mounts apart. They SHALL also test that an absent spec still uses `bone.json`.

11.4 THE SYSTEM SHALL have unit tests for the hourglass: falling grains on hover and idle, the first-load drain, the turn on press, and the still end state under reduced motion.

11.5 THE SYSTEM SHALL have Playwright e2e tests in `apps/launcher/e2e` that open the launcher, follow "Raise a new app", summon an app from a preset, see the three checks tick, add an item inside the frame, reload and still see it, open it in its own tab, and reload it offline. They SHALL save screenshots at 1440 px and 390 px to `docs/screenshots`.

11.6 THE SYSTEM SHALL have a Playwright test that makes the same flow under `prefers-reduced-motion`, and a network guard that fails if any request leaves the machine.

11.7 THE SYSTEM SHALL update the launcher tests and the build test for the new pages, the new pill and the summoned worker, and keep the check that no worker sits at the root of `dist/`.

11.8 THE SYSTEM SHALL pass `bun run test`, `bun run typecheck`, `bun run e2e`, `bun run hook:boundary` and `bun run hook:spec` before the spec is closed.

## Requirement 12: Ported effects (core)

**User story:** As a judge, I want the summon moment to feel like bones assembling in a crypt, using proven effects, with the source credited.

### Acceptance criteria

12.1 THE SYSTEM SHALL port each effect below from [Magic UI](https://magicui.design) (MIT) faithfully to plain TypeScript and CSS in `packages/ossuary-core/src/ui/effects/`, with no framework, no Tailwind, no new dependency and no copied React code. Each file SHALL carry a comment at its top that names the Magic UI component it ports, the site and the licence (for example `Ported from Magic UI BorderBeam, https://magicui.design, MIT`), and `design/DESIGN.md` SHALL carry the same credit.

12.2 THE SYSTEM SHALL give every effect a generic name, no domain word and no colour literal. Colours, durations, easings and radii SHALL come from the core tokens only, and the look SHALL be bone (`--text`), ember (`--motif-flame`, `--glow-urgent`, `--accent` in the crypt) and sand (`--motif-moon`), never a generic neon or rainbow glow.

12.3 THE SYSTEM SHALL provide `border-beam` (Magic UI BorderBeam): a short light that travels around the border of a rounded box and follows the box's radius. THE SYSTEM SHALL use it on the summon frame while the ritual runs, and SHALL stop it, and remove its layer, when the app starts.

12.4 THE SYSTEM SHALL provide `shimmer` (Magic UI ShimmerButton): a slow light sweep across a pill. THE SYSTEM SHALL use it on the launcher's "Raise a new app" pill and on "Raise it". The pill SHALL keep its colours, its label and its contrast: the sweep SHALL be drawn behind the label, in the pill's `--ink-hover` colour, so the label contrast at the brightest frame is never below that of the hover state.

12.5 THE SYSTEM SHALL provide `beam` (Magic UI AnimatedBeam): an SVG path between two elements with a gradient pulse that travels along it. It SHALL find its endpoints from the two elements' measured boxes, relative to a shared container, and SHALL recompute the path when the container or either element is resized and when the window is resized. THE SYSTEM SHALL use it on the summon page from the JSON panel to the frame while the bones fly, and on the launcher hero (Requirement 13).

12.6 THE SYSTEM SHALL provide `ticker` (Magic UI NumberTicker): it counts a number up from 0 to its value with a spring-like ease. The text after the count SHALL always be the true value, and the count SHALL never show a number above it. The element SHALL expose the final value as visually hidden text from the first frame, and its moving digits SHALL be `aria-hidden`, so a screen reader never reads a partial number. THE SYSTEM SHALL use it for the days left in the check "The engine counted a first item" and for the file count in the check "The core boundary holds".

12.7 THE SYSTEM SHALL provide `blur-fade` (Magic UI BlurFade): an entrance of opacity, blur and a short rise, with a stagger between siblings. THE SYSTEM SHALL use it for the launcher intro and the three app cards, and for the three summon panels (form, JSON and frame). It SHALL NOT be used on the item cards inside an app, whose words never fade in (`design/DESIGN.md` section 5). Content SHALL be fully visible without script.

12.8 THE SYSTEM SHALL provide `spotlight` (Magic UI MagicCard): a soft radial light that follows the pointer inside a card, in the card's own `--accent` tint. THE SYSTEM SHALL use it on the three launcher app cards. It SHALL react to a fine pointer only, and SHALL not change the card's text, size, focus ring or link behaviour.

12.9 THE SYSTEM SHALL provide `dust` (Magic UI Particles): a canvas of slow drifting specks of bone dust behind the launcher and behind the summon page. It SHALL draw at most 60 specks at low alpha (at most 0.35), SHALL pause its animation loop while the tab is hidden, SHALL never intercept pointer events, and SHALL draw only in the crypt (dark) mode. WHEN the mode changes to light, it SHALL clear and remove its canvas, and WHEN the mode changes back, it SHALL start again.

12.10 THE SYSTEM SHALL keep every effect `aria-hidden` or purely presentational, with no role, no tab stop and no text that a screen reader reads, except the hidden final value of `ticker`.

12.11 WHERE `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL render each effect in its end state with no movement: `border-beam` draws nothing, `beam` draws its static path with no pulse, `shimmer` draws no sweep, `spotlight` draws no light, `ticker` shows the final value at once, `blur-fade` shows the content at once, and `dust` draws nothing.

12.12 THE SYSTEM SHALL give each effect a unit test, written first, that covers its geometry or timing as a pure function where it has one, its end state under reduced motion, its `aria-hidden` or hidden-text rule, and its teardown (`stop()` leaves no listener, observer, frame request or node behind). A further test SHALL check that every ported file starts with the credit comment of 12.1, and that no file in `effects/` contains a domain word or a colour literal.

## Requirement 13: The launcher leads with the wow moment and the stakes

**User story:** As a judge who opens the launcher, I want to see what is at stake and what the skeleton does, in the first screen, with the one action in reach.

### Acceptance criteria

13.1 THE SYSTEM SHALL show, in the lede and above or beside the cards, one line of plain text that names what people lose: "The milk you poured out. The TV that died a week after its warranty. The library fine." It SHALL keep the headline "Everything expires. Know when." and the existing sentence about the bone spec after it.

13.2 THE SYSTEM SHALL show a hero visual in the first screen: a small chip that reads `bone.json` with the caption "One spec, three apps", and three beams that run from the chip to the three app cards. The chip SHALL be plain text, not a link and not a button. The beams SHALL be drawn with `beam` (Requirement 12) and be `aria-hidden`.

13.3 THE SYSTEM SHALL show the headline, the stakes line, the chip, the three cards and the pill "Raise a new app" in the first screen, without scrolling, at 1440x900 and at 390x844. The pill SHALL be the launcher's one primary pill and SHALL use `shimmer`.

13.4 THE SYSTEM SHALL end each beam on its own card, and SHALL keep each beam attached to its card when the window is resized, the cards are dealt at different heights, or the layout changes between the desktop and phone arrangements.

13.5 WHERE `prefers-reduced-motion: reduce` is set, or in the light mode, THE SYSTEM SHALL show the same hero with the beams as still lines and no pulse, and the same text. The meaning of the page SHALL NOT depend on the beams, the dust or the entrance.

13.6 THE SYSTEM SHALL keep the launcher's axe result free of violations at 1440 px and 390 px in the crypt and in light, and SHALL keep every target at least 44x44 px.

## Requirement 14: An honest mention count

**User story:** As a judge who typed my own name, I want the "core files mention" line to mean something, not show a green tick next to "76 core files".

### Acceptance criteria

14.1 WHEN THE SYSTEM counts the core files that mention the new app's words (Requirement 6.5), it SHALL ignore generic words that the skeleton itself uses. The ignore list SHALL contain at least: name, item, date, day, week, month, year, start, started, lifespan, stage, ends, soon, last, alarm, domain, app, thing.

14.2 THE SYSTEM SHALL compare whole words, case-insensitively, after the 3-letter minimum of 6.5, so a typed "Domain name" counts no words and a typed "Passport" still counts "passport".

14.3 WHEN the count is 0, THE SYSTEM SHALL show the mention line with a tick glyph and the words "0 core files mention <words>" (or "No distinctive words to look for", when every word was ignored). WHEN the count is above 0, THE SYSTEM SHALL show a neutral glyph (not a tick, not a failure glyph) and plain words, such as "3 core files mention <words>". The line SHALL never be marked failed, because the count is reported, not a failure (6.5).

14.4 THE SYSTEM SHALL keep the count at 0 for all four presets. THE SYSTEM SHALL still report a doctored source that contains a distinctive word as nonzero.

## Requirement 15: Names and labels that read naturally

**User story:** As a visitor who types my own thing, I want the form and the generated app to use words that fit it.

### Acceptance criteria

15.1 WHEN the visitor types in the name field, THE SYSTEM SHALL clear the pressed state of the preset chips, since the form no longer matches a preset. Activating a chip SHALL press it again.

15.2 WHILE the label of lifespan 1 has not been edited by the visitor, THE SYSTEM SHALL keep it equal to the name. Editing that label SHALL stop the following. Activating a preset chip SHALL set the preset's own labels, and following SHALL resume only when the preset's first label equals its name (Passport does, Gym pass does not).

15.3 WHEN the visitor activates "Add a lifespan", THE SYSTEM SHALL give the new lifespan a real default label from this list, in order, skipping any already used on the form (case-insensitive): "Renewal", "Reminder", "Grace period", "Review". It SHALL never produce a label such as "Lifespan 2".

15.4 THE SYSTEM SHALL label each date field "Start date" for one lifespan and "Start of <label>" for more than one. This replaces the labels of 3.4 ("Started on", "<label> started on"). The label SHALL read naturally for every preset and every default label of 15.3, and SHALL never be of the form "<label> started on".

15.5 THE SYSTEM SHALL label the first stage "Active" (tone `fresh`), with no word that belongs to one kind of thing. The other stage labels stay "Ending soon", "Last days" and "Ended".

15.6 THE SYSTEM SHALL keep every spec built from the form valid and unchanged in structure (ids, thresholds, tones), and keep the stage ids as they are.

15.7 THE SYSTEM SHALL word every preset lifespan label as a noun that reads after "Start of" ("Start of Feed", "Start of Discard"). The Sourdough starter label "Discard by" becomes "Discard".

## Requirement 16: A summoned app starts with samples

**User story:** As a visitor who just raised an app, I want to see the decay at once, not an empty screen.

### Acceptance criteria

16.1 THE SYSTEM SHALL provide `buildSamples(spec, today)` for the summoned app. It SHALL be pure and deterministic: `today` is passed in, and it uses no `Date.now()`, no `new Date()` without arguments, no DOM and no storage.

16.2 THE SYSTEM SHALL return 3 sample items built from the spec: one with plenty of time left (its first lifespan started today, so all of it is left, which is its first stage for any lifespan longer than one day), one that ends soon (its first lifespan is in the last stage before `dead`), and one already dead (its first lifespan is in the `dead` stage). Each SHALL have a name that is generic and does not name the spec's domain, and each SHALL fill every required field of the spec.

16.3 THE SYSTEM SHALL check the three samples with `evaluate`: the stages they reach SHALL be as 16.2 states, for every preset and for every unit from 1 to 4 lifespans. WHERE a spec has several lifespans, the samples SHALL fill every start field so that the first lifespan decides the sample's stage.

16.4 THE SYSTEM SHALL pass the samples through the template's existing samples support in `AppDeps`, so the first visit shows the sample note and "Clear samples" with no new code in the template, and a later visit never re-adds them.

16.5 THE SYSTEM SHALL keep the samples per app id: raising a second app gives it its own samples, and clearing one app's samples leaves the other's.

## Requirement 17: The ritual is seen on desktop

**User story:** As a judge on a laptop, I want to watch the bones fly and snap, not find the app already built below the fold.

### Acceptance criteria

17.1 WHEN "Raise it" is pressed, THE SYSTEM SHALL scroll the frame into view at every width, desktop included, so the frame is at least 60% inside the viewport when the bones start to fly. WHERE `prefers-reduced-motion: reduce` is set, the scroll SHALL be instant and not smooth.

17.2 THE SYSTEM SHALL draw the flying bones larger: the glyph at least 40px (was smaller), with a visible start scale, and SHALL animate each bone to its slot with a scale-up to at least 1.25 and a settle back to 1 when it lands, in addition to the existing 6px settle. The ritual SHALL still finish in no more than 4 seconds (5.4).

17.3 THE SYSTEM SHALL keep the bones `aria-hidden`, without a role or tab stop, using tokens only for their colour and size where a token exists.

17.4 WHERE `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL behave as before: no bones, no scale, the finished frame and the three checks at once (5.5).

## Requirement 18: The gate stays green

**User story:** As the reviewer, I want the five fixes to break nothing and to know which e2e expectations changed.

### Acceptance criteria

18.1 THE SYSTEM SHALL keep every existing unit test green. A test that asserts an old label ("Started on", "<label> started on", "Fresh" as the first stage, "Lifespan 2", the old mention line) SHALL be updated in the same task that changes the label, and SHALL keep checking what it checked before.

18.2 THE SYSTEM SHALL update the expectations in `apps/launcher/e2e/summon.spec.ts` that assert the old labels, and the run summary SHALL list each one changed. Playwright is not run by the builder, so these edits are checked by the reviewer.

18.3 THE SYSTEM SHALL pass `bun run test` and `bun run typecheck` after each of tasks 13 to 17, and keep `bun run hook:boundary` and `bun run hook:spec` green.

## Requirement 19: The mention count ignores motif art, and a tick means 0

**User story:** As a judge who typed "Smoke alarm battery", I want "core files mention" to point at real domain code, not at the candle's smoke, and I do not want a green tick next to a count that is not 0.

A second juror raised "Smoke alarm battery" and read "4 core files mention smoke, battery" beside a green tick on the boundary row. "Fire extinguisher" gave 2. The files were the motif art (the candle draws smoke and a flame, `oss-decay` styles them) and two test files with a helper named `fire`. This requirement amends 6.5 and 14.3.

### Acceptance criteria

19.1 WHEN THE SYSTEM counts the core files that mention the new app's words (6.5), it SHALL leave out the motif registry and the art that draws the motifs: every file under `src/ui/motifs/` and the decay element `src/ui/elements/oss-decay.ts`. It SHALL also leave out test files (`*.test.ts`), which name their own helpers and fixtures. Every other core file is still scanned.

19.2 THE SYSTEM SHALL write the reason in `checks.ts` and in `design.md`: motif art names its own shapes (a flame, smoke, sand), so a word in it is the art's vocabulary and not domain logic. The exclusion applies to the mention count only. `checkBoundaryFiles` still reads every file, so a domain word in motif art still fails "The core boundary holds".

19.3 THE SYSTEM SHALL keep the exclusion in one exported list in `checks.ts`, so a test can read it, and SHALL NOT exclude any other path (a doctored `src/ui/a.ts` that contains the word still counts).

19.4 THE SYSTEM SHALL count 0 for "Smoke alarm battery" and "Fire extinguisher" over the real core sources, and SHALL still count a doctored non-art source that contains "smoke" as nonzero.

19.5 THE SYSTEM SHALL show a tick on the boundary row only when the count is 0. WHEN the count is above 0, the row SHALL show the neutral glyph (the open ring of the `steady` tone, not a tick, not the alert glyph), carry `data-state="notice"`, and say so in words next to the count: "N core files mention <words>. Reported, not a failure." The check still passes and the ritual goes on.

19.6 THE SYSTEM SHALL keep the sub line of 14.3 as it is when the count is 0 (tick, "0 core files mention <words>" or "No distinctive words to look for").

## Requirement 20: Typed names start from a neutral length

**User story:** As a visitor who types my own thing, I do not want to inherit Passport's 10 years or see my typed name as the field label.

### Acceptance criteria

20.1 WHEN the visitor types in the name field, THE SYSTEM SHALL set lifespan 1's length to 1 and its unit to years (the neutral default), unless the visitor has changed that length or unit themselves since the last preset was activated. Only lifespan 1 is reset. The inputs are updated in place, so focus is not lost.

20.2 WHEN a preset chip is activated, THE SYSTEM SHALL use the preset's own length and unit, and SHALL treat the length as not changed by the visitor again. Editing lifespan 1's amount or unit SHALL mark it as changed, and a later keystroke in the name field SHALL then leave it alone.

20.3 THE SYSTEM SHALL label the title field of the built spec "Name", for every input, instead of the name as typed. The add sheet of the summoned app therefore shows "Name". This amends 3.4.

20.4 THE SYSTEM SHALL keep the empty-state copy and the add label built from the typed name as before.

## Requirement 21: Samples are named for the app

**User story:** As a visitor who raised "Passport", I want the three samples to read like passports, not like stages.

### Acceptance criteria

21.1 THE SYSTEM SHALL name the three samples of a summoned app from the app's name: "My <name>", "Spare <name>" and "Old <name>" in the order plenty, ending soon and dead, where `<name>` is the trimmed app name with its first letter in lower case, unless its second letter is also upper case (an acronym such as "TV" stays as typed). "Passport" gives "My passport", "Spare passport" and "Old passport". This amends 16.2, which required generic names.

21.2 THE SYSTEM SHALL keep a sample name within the schema's text limit (80 characters), cutting the app name part when needed, and SHALL keep `buildSamples` pure and deterministic.

21.3 THE SYSTEM SHALL keep every other property of 16.2 and 16.3 (stages reached, every required field filled, the days shifting with `today`).

## Requirement 22: Stage words that fit the time left

**User story:** As a visitor with a 10-year passport, I do not want to be told "Last days" with 4 months left.

### Acceptance criteria

22.1 THE SYSTEM SHALL cap the stage thresholds of 3.6 so the words fit: `urgent` ("Last days") enters at most 7 days before the end, and `soon` ("Ending soon") at most 90 days before the end. Each stays at least 1. A 10-year lifespan therefore has `soon` at 90 days and `urgent` at 7 days.

22.2 THE SYSTEM SHALL still compute them as before below the caps: `soon` at the larger of 1 and 25% of the duration rounded up, `urgent` at the larger of 1 and 7% rounded up, then take the smaller of each and its cap.

22.3 THE SYSTEM SHALL keep the thresholds strictly falling and drop a middle stage whose threshold is not strictly below the one before it (3.6), so every lifespan has at least two stages.

22.4 THE SYSTEM SHALL check 22.1 to 22.3 with a fast-check property over every amount (1 to 999) and unit: `soon <= 90`, `urgent <= 7`, both `>= 1`, the thresholds fall, and the last stage is `dead`.

22.5 THE SYSTEM SHALL keep the samples of Requirement 21 and the checks valid with the new thresholds: the ending-soon sample is still in the last stage before `dead`, for every preset and every unit.

## Requirement 23: The bones stay inside the frame

**User story:** As a judge watching the ritual, I want the bones to land in the app frame and never drift over the buttons below it.

### Acceptance criteria

23.1 THE SYSTEM SHALL clip the layer of flying bones to the box of the frame, so no bone is drawn outside it at any moment, including the scale-up as it lands. In particular no bone is drawn over "Download bone.json" or the checks list below the frame. A bone that starts in the JSON panel is seen when it enters the frame.

23.2 THE SYSTEM SHALL compute the clip from the measured boxes of the page and the frame (a pure function, `clipToFrame(page, frame)`, that returns a CSS `inset()` string), set it when the flight starts and clear it when the bones are removed.

23.3 THE SYSTEM SHALL keep the bones `aria-hidden`, the 4 second limit (5.4) and the reduced-motion behaviour (no bones, no clip).

## Requirement 24: The raise bar hides no choice

**User story:** As a judge on a laptop at 1440x900, I want to see every motif and palette choice, with "Raise it" in reach.

### Acceptance criteria

24.1 THE SYSTEM SHALL NOT make the "Raise it" bar sticky at 900 px and wider. There it sits at the end of the form, in the flow, with no fade and no overlap, so no choice is ever covered. This amends the sticky rule of the form panel.

24.2 THE SYSTEM SHALL keep the bar sticky below 900 px (the phone), where the primary pill sits at the bottom, with the fade. The bar is the last thing in the form, so when the page is scrolled to the end the last choice sits above it.

24.3 THE SYSTEM SHALL show every motif and palette choice, uncovered, at 1440x900 (checked in e2e for each choice, by hit-testing its centre after scrolling it into view).

## Requirement 25: The word for the end is generic and set by the spec

**User story:** As a Library Lich user, I want to read "Due in 20 days", not "Expires in 20 days".

### Acceptance criteria

25.1 THE SYSTEM SHALL accept an optional `endWord` on a lifespan in the bone spec: a text of 1 to 24 characters. It SHALL default to "Expires" when absent. The JSON schema export (`bone-spec.schema.json`) SHALL list it as an optional property.

25.2 THE SYSTEM SHALL copy `endWord` onto each lifespan evaluation when the spec sets it, and leave the key out when it does not. The engine stays pure.

25.3 THE SYSTEM SHALL use the word in the core's trace total ("Due Wed 18 Nov") and in the countdown text: the accessible name and the lifespan card ("Loan: due in 20 days, Monday 16 November."), and the sheet preview ("Due in 4 days · Fri 20 Nov"). With the default word every string stays exactly as it is today, including "expired 3 days ago".

25.4 WHEN the word is not the default, THE SYSTEM SHALL build the clause as "<word> in N days", "<word> today" and "<word> N days ago" ("Due 3 days ago"), with the word in lower case inside a sentence and with its first letter in capitals at the start of a sentence or a trace line.

25.5 THE SYSTEM SHALL keep domain words out of the core: the word is data from the spec, and the core holds only the default "Expires".

25.6 THE SYSTEM SHALL set `"endWord": "Due"` on the loan lifespan of `apps/library-lich/bone.json`, and leave Pantry Reaper, Warranty Wraith, the template and every summoned app as they are.

25.7 THE SYSTEM SHALL update the Library Lich e2e expectations that read the old word, and list them in the summary.

## Requirement 26: The gate stays green

**User story:** As the reviewer, I want the seven fixes to break nothing and to know which e2e expectations changed.

### Acceptance criteria

26.1 THE SYSTEM SHALL keep every existing unit test green. A test that asserts an old behaviour (the thresholds of 3.6, the generic sample names of 16.2, the label of the title field, the boundary row state) SHALL be updated in the same task that changes it and keep checking what it checked before.

26.2 THE SYSTEM SHALL update the expectations in `apps/launcher/e2e` and `apps/library-lich/e2e` that assert the old behaviour, and the run summary SHALL list each one. Playwright is not run by the builder.

26.3 THE SYSTEM SHALL pass `bun run test` and `bun run typecheck` after each of tasks 18 to 24, and keep `bun run hook:boundary` and `bun run hook:spec` green. A failure only in the files of the parallel `stage-alerts` work (`packages/ossuary-core/src/alerts/`, the apps' `app.ts` alerts control) is noted and does not block, and none of those files is edited by this spec.

## Requirement 27: A fourth app is born from the launcher

**User story:** As a judge who opens the launcher, I want to type a name, press one pill and watch a fourth app being raised, without first finding the summon page.

A third juror asked for this. It amends 1.1, 12.4 and 13.3: the launcher's one primary pill is now "Raise it", the submit of a name box, and no longer a link called "Raise a new app". The quiet remix link of 1.2 stays.

### Acceptance criteria

27.1 THE SYSTEM SHALL show in the launcher hero a form with a text field and the one primary pill "Raise it" beside it. The field SHALL have a visible label, "Name a thing that expires", tied to it with `for` and `id`. The pill SHALL be a submit button, SHALL keep `shimmer`, and SHALL be the only primary pill on the launcher. "How remixing works" SHALL stay a quiet link in a new tab.

27.2 WHEN the form is submitted with a name that is not blank after trimming, THE SYSTEM SHALL go to `summon.html?name=<name>&raise=1` in the same tab, with the name URL-encoded and cut to 60 characters. Pressing Enter in the field SHALL submit.

27.3 WHEN the form is submitted with a blank name, THE SYSTEM SHALL go to `summon.html` with no parameters, as the old link did.

27.4 WHEN `summon.html` loads with a `name` parameter that is not blank, THE SYSTEM SHALL put it in the name field as if the visitor had typed it, so 15.1, 15.2 and 20.1 apply: no preset chip is pressed, lifespan 1 is named after it and takes the neutral length of 1 year. THE SYSTEM SHALL read the parameters once, and then remove the query from the address bar (`history.replaceState`), so a reload or a copied address shows the plain form.

27.5 WHEN `raise=1` is also present and the built spec is valid, THE SYSTEM SHALL start the ritual by itself after the page has loaded, exactly as if "Raise it" had been pressed (so the frame scrolls into view, 17.1). IF the spec is not valid (for example the name is the id of a built-in app), THEN THE SYSTEM SHALL not start the ritual and SHALL show the reason next to the name field (2.6). WHEN `raise` is absent or not `1`, THE SYSTEM SHALL only fill the name.

27.6 THE SYSTEM SHALL treat both parameters as untrusted input: the name is set as a field value only (never as markup), control characters are removed, it is trimmed and cut to 60 characters, a name that is blank after that counts as absent, and any other parameter is ignored. The launcher field SHALL carry `maxlength="60"`.

27.7 THE SYSTEM SHALL keep the headline, the stakes line, the `bone.json` chip, the three cards, the name box and its pill inside the first screen at 1440x900 and at 390x844, with no scrolling and no horizontal scroll. Every target SHALL be at least 44x44 px and the field SHALL have a visible focus ring. The field and the pill SHALL sit in one row at both sizes. The look SHALL use tokens only, and reduced motion SHALL behave as before.

27.8 THE SYSTEM SHALL make no network request for this: the only effect of the form is navigation to a page of the same site.

27.9 THE SYSTEM SHALL have unit tests, written first, for the address builder and reader (27.2, 27.3, 27.6), the launcher form (27.1, 27.2, 27.3, 27.7 as far as jsdom can say) and the summon page (27.4, 27.5), and Playwright cases in `apps/launcher/e2e` for the first screen (27.7) and for the whole path: type a name on the launcher, press "Raise it" and land on the running app. Playwright is not run by the builder, so the run summary SHALL list every e2e expectation changed or added.


## Requirement 27: The add pill never covers a tab

**User story:** As a visitor on a phone who raised "Smoke alarm battery", I want to reach Import, and I want to read what the pill does.

A third juror found that at 390 px the pill "Add Smoke alarm battery" grew past 160 px and covered the Import tab of the bottom bar. This amends the primary pill rule of `design/DESIGN.md` section 6 for the phone bar. The change is in the core shell and button, so every app has it.

### Acceptance criteria

27.1 WHILE the viewport is narrower than 900 px, THE SYSTEM SHALL fix the width of the shell's primary pill to 160 px (never wider), so it cannot reach the tabs on either side at 390 px.

27.2 WHEN the label does not fit, THE SYSTEM SHALL cut it with an ellipsis. The full label SHALL stay the text of the button, so its accessible name is unchanged ("Add Smoke alarm battery"). THE SYSTEM SHALL NOT change the label or use `aria-label` for this.

27.3 THE SYSTEM SHALL keep the pill's height (56 px on a phone), its 160 px minimum for short labels, its colours and its desktop look as they are, and SHALL leave every other button variant free to grow.

27.4 THE SYSTEM SHALL leave `.bottom` tabs at 44 px or more and not covered, checked with the stylesheet text in a unit test. The reviewer checks the 390 px layout with a long name in e2e.

## Requirement 28: The sample strip follows the samples

**User story:** As a visitor who opens my raised app in its own tab, I want the same "sample items" strip I saw in the frame, while samples are still there.

### Acceptance criteria

28.1 WHEN `seedFirstVisit` adds samples, THE SYSTEM SHALL remember their ids in `localStorage["ossuary:<spec id>:samples"]` as a JSON list of strings. An unreadable value, a wrong shape or throwing storage SHALL read as "none" and SHALL NOT throw.

28.2 THE SYSTEM SHALL export `readSampleIds(specId, storage?)` and `forgetSampleIds(specId, storage?)` from the core UI, next to `seedFirstVisit`.

28.3 WHEN the template app opens, it SHALL use the ids just added or, on a later visit, the remembered ids, and SHALL show the sample note above the list while any of them is still in the store, in the frame and in its own tab alike.

28.4 WHEN the last remembered sample is gone (removed, or cleared with "Clear samples"), THE SYSTEM SHALL remove the note and forget the ids. "Clear samples" SHALL remove every remembered sample that is still present.

28.5 THE SYSTEM SHALL NOT re-add samples on a later visit (the existing rule of the first visit stays), and SHALL NOT show the note for items the visitor added.

## Requirement 29: The template app words the end like the alerts do

**User story:** As a Library Lich user, I want the home line to say "Dracula: due today".

### Acceptance criteria

29.1 THE SYSTEM SHALL build the home line of the bone-forge template app with `endLine` (stage-alerts 9.6), for the first two items ending within 7 days, so a spec with `"endWord": "Due"` reads "Dracula: due today, Frankenstein: due in 2 days." and a spec without one reads as before ("Late one: Window ends in 3 days.").

29.2 THE SYSTEM SHALL word the home headline with the end word when every item ending this week has the same one: "2 due this week", "1 due this week", "Nothing due this week". Otherwise it keeps "N end this week", "1 ends this week" and "Nothing ends this week".

29.3 THE SYSTEM SHALL leave the labels out of that line by the rule of stage-alerts 9.4, so "Spare smoke alarm battery: ends in 3 days." has no repeated name.

29.4 THE SYSTEM SHALL keep `apps/library-lich/src/app.ts` byte-for-byte equal to the template's `app.ts`, and keep Pantry Reaper's and Warranty Wraith's home lines as they are.

## Requirement 30: The gate stays green

30.1 THE SYSTEM SHALL update the e2e expectations that read the old words (`apps/library-lich/e2e/library-lich.spec.ts` line of the home text) and add one for the pill at 390 px, and the run summary SHALL list them. Playwright is not run by the builder.

30.2 THE SYSTEM SHALL pass `bun run test` and `bun run typecheck` after each of tasks 26 to 29, and keep `bun run hook:boundary` and `bun run hook:spec` green. A failure only in `apps/launcher` (the parallel hero and summon-page work) is noted and does not block.


## Requirement 31: A typed name gets its own look

**User story:** As a judge who raised "Fire extinguisher" after "Passport", I want the new app to look like itself, not like Pantry Reaper renamed.

A fourth juror raised apps from the launcher's name box and saw the same candle and the same ember palette every time, because the form starts on the first motif and the first palette. This amends 2.5 and 2.2 for a typed name only.

### Acceptance criteria

31.1 THE SYSTEM SHALL provide `deriveLook(name)` in the launcher (`apps/launcher/src/summon/look.ts`). It SHALL be pure and deterministic, use no `Date`, DOM, storage or random source, and return `{ motif, palette }`: one of the three motifs and one of the four palettes, chosen by a stable hash of the name. The name is trimmed and lower-cased before it is hashed, so "Fire Extinguisher " and "fire extinguisher" give the same look.

31.2 THE SYSTEM SHALL pick the motif and the palette from independent parts of the hash, so the 12 combinations are all reachable. For a fixed list of at least 12 different sample names, `deriveLook` SHALL produce at least 3 different palettes and all 3 motifs, so different names look different.

31.3 WHEN the visitor types in the name field (or the name arrives from the launcher, 27.4), THE SYSTEM SHALL set the motif and the palette to `deriveLook(name)`, update the two radio groups in place, and show the result in the JSON and in the frame skeleton. WHEN the typed name is blank after trimming, THE SYSTEM SHALL use the default look (the form's first motif and first palette).

31.4 WHEN the visitor picks a motif, THE SYSTEM SHALL keep that motif for the rest of the visit, whatever is typed or pressed later. The same holds for the palette, independently: picking one does not stop the other from following the name.

31.5 WHEN a preset chip is activated, THE SYSTEM SHALL give the form the default look for each axis the visitor has not picked, and SHALL leave a picked axis as picked. Presets keep the look they have today. Activating a chip SHALL NOT derive a look from the preset's name.

31.6 THE SYSTEM SHALL keep every derived look valid: each of the four palettes is a theme of an existing app or of the launcher, so the contrast check passes in both modes for every name.

31.7 THE SYSTEM SHALL keep the deterministic result across visits: raising "Fire extinguisher" twice gives the same motif, palette and spec.

## Requirement 32: The ended card stands out

**User story:** As a visitor with an expired item, I want the card to read as a ghost at a glance, in every app.

### Acceptance criteria

32.1 THE SYSTEM SHALL draw an ended (`dead`) item card with a clearer ghost treatment than today's: the dashed outline in `--text-3` (brighter than `--line-strong`, at least 4.5:1 on the canvas in both modes), keeping its 1.5px width so the card does not change size, the motif at 55% opacity and greyscale as before, and a stage pill that stays readable. THE SYSTEM SHALL keep the number and the name in `--text`, with no opacity or colour step on any text (design section 5, "Fade the decoration, never the words").

32.2 THE SYSTEM SHALL keep the stage pill on a dead card (the card variant), with the `dead` tone's word and tombstone glyph at full strength and no opacity. A dead row (phone) keeps no pill, because its group header carries the stage (design section 6).

32.3 THE SYSTEM SHALL give the dead card a faint inner wash from `--text-3` at 3% (a ghost's milky body), drawn behind the text, so the card is a ghost and not an empty hole. It SHALL be a token-based colour (`color-mix` of `--text-3`), never a colour literal. (6% was tried first and rejected: `--text-3` words fell to 4.39:1 on it in light.)

32.4 THE SYSTEM SHALL keep every text pair of the dead card at 4.5:1 or more over the wash, and the outline at 4.5:1 on the canvas, in both modes, checked in a unit test with the same blending the existing ghost-card test uses.

32.5 THE SYSTEM SHALL leave the gutter animation, its keyframes and its reduced-motion behaviour as they are: under `prefers-reduced-motion: reduce` the card is the still ghost card at once, with the new outline and wash, and no keyframe is added.

32.6 THE SYSTEM SHALL use tokens only (no hex, `rgb(` or `hsl(` literal in the new rules) and no domain word, and SHALL change only `packages/ossuary-core/src/ui/elements/oss-item` and its styles.

## Requirement 33: A short add label when the full one does not fit

**User story:** As a visitor on a phone with an app called "Fire extinguisher", I want to read "Add" on the pill, not "Add Fire exti...".

A fourth juror saw the 160px pill cut the label. This amends 27.2 of the pill requirement (the earlier Requirement 27, "The add pill never covers a tab"), which cut the label with an ellipsis and forbade an `aria-label`.

### Acceptance criteria

33.1 THE SYSTEM SHALL give `oss-button` an optional `short` attribute: a short visible label for when the full label does not fit. WHEN `short` is absent and the label has two or more words, THE SYSTEM SHALL use the label's first word ("Add Fire extinguisher" gives "Add"). A one-word label has no short form.

33.2 WHEN the label's text is wider than the room it has (measured after layout, and again on every resize and font load), THE SYSTEM SHALL show the short label instead. WHEN the room grows enough for the full label, THE SYSTEM SHALL show the full label again. A label that fits is never shortened, so a desktop pill reads in full.

33.3 WHILE the short label shows, THE SYSTEM SHALL keep the full words as the accessible name of the button, with `aria-label` set to the full text ("Add Fire extinguisher"). WHILE the full label shows, no `aria-label` is added for this, as before. The text content of the host stays the full label in both cases, so a test or a screen reader reading the host finds the full words.

33.4 THE SYSTEM SHALL keep the 160px fixed width, the 56px height, the colours and the ellipsis rule as the fallback for a one-word label that still does not fit. Other variants are unchanged and free to grow.

33.5 THE SYSTEM SHALL apply this to every `oss-button` (primary and others) through the one element, so every app has it, with no app code and no domain word in core. The shell's phone bar needs no change.

33.6 THE SYSTEM SHALL measure through a seam a test can stub (the label's `scrollWidth` and `clientWidth`), because happy-dom has no layout, and SHALL stop observing when the element is removed.

33.7 WHERE `prefers-reduced-motion: reduce` is set, nothing changes: the swap is instant and has no animation in any mode.

## Requirement 34: The gate stays green

34.1 THE SYSTEM SHALL keep every existing unit test green. A test that asserts an old behaviour (a typed name keeping the candle and ember look, `narrow-pill.test.ts` asserting no `aria-label` at all, the old dead outline colour) SHALL be updated in the same task that changes it and keep checking what it checked before.

34.2 THE SYSTEM SHALL update the e2e expectations in `apps/launcher/e2e` and in the apps' `e2e` folders that assert the old behaviour, and the run summary SHALL list each one. Playwright is not run by the builder.

34.3 THE SYSTEM SHALL pass `bun run test` and `bun run typecheck` after each of tasks 30 to 32, and keep `bun run hook:boundary` and `bun run hook:spec` green. A failure only in the files of the parallel alerts work (`packages/ossuary-core/src/alerts/`, the `oss-alerts` control) is noted and does not block, and none of those files is edited by this spec.


## Requirement 35: A raised app can be shared as a link

**User story:** As a visitor who raised an app, I want to send it to someone as a link, and I want a visitor who opens such a link to stay in control of what happens on their device.

A fifth juror asked for this. The link carries the bone spec in the address hash, so no server is involved and nothing is uploaded. A link is untrusted input: it can fill the form and say so, and it can never raise an app or write to storage. Only the visitor's click on "Raise it" does that, as today (Requirement 27 on the launcher's name box, whose session-storage intent is not used here).

### Acceptance criteria

35.1 THE SYSTEM SHALL provide, in `apps/launcher/src/summon/share.ts`, `encodeSpec(spec)` and `decodeSpec(payload)`. The module SHALL be pure: no DOM, no `window`, no storage, no clock and no network. `encodeSpec` SHALL write the spec as compact JSON, compress it with `CompressionStream("deflate-raw")` and write it as unpadded base64url with the prefix `z.`. WHERE `CompressionStream` is missing, it SHALL write the JSON as plain unpadded base64url with the prefix `p.`.

35.2 THE SYSTEM SHALL have `decodeSpec` return a spec only when the payload has a known prefix, only base64url characters, valid UTF-8 and valid JSON, and the result passes `parseBoneSpec`. IF the payload is broken, longer than 8 KB (8192 characters), would decode to more than 8 KB (8192 bytes), is not a valid spec, or is a `z.` payload while `DecompressionStream` is missing, THEN `decodeSpec` SHALL return nothing and SHALL NOT throw. The decoded size limit SHALL be enforced while reading the stream, so a small payload cannot expand into a large one.

35.3 THE SYSTEM SHALL have `encodeSpec` return nothing for a spec whose payload would be over 8 KB, so no link is made that `decodeSpec` would refuse.

35.4 THE SYSTEM SHALL provide `readSharePayload(hash)`, which returns the payload of an address hash of the form `#spec=<payload>` and nothing for any other hash, and `shareLink(base, payload)`, which returns the absolute address of `summon.html` next to `base` with `#spec=<payload>`.

35.5 THE SYSTEM SHALL provide `inputFromSpec(spec)`, which returns the form input (name, lifespans, motif, palette) that a spec stands for, or nothing when the spec cannot be shown in the form: a lifespan whose base is not a duration, a motif that is not one of the three, or a theme that matches none of the four palettes. Only what the form can show is ever used, and the page raises from the form's own `buildSpec`, so a link can never bring in a rule, a field or a colour that the form could not make.

35.6 THE SYSTEM SHALL show "Copy share link" next to "Open in its own tab", only after a raise, and only while "Open in its own tab" is shown. WHEN it is pressed, THE SYSTEM SHALL encode the spec that was raised (not what the form says now), copy `summon.html#spec=<payload>` as an absolute address to the clipboard, and say so in words in a `role="status"` line ("Link copied. Anyone who opens it can raise this app on their own device."). IF the clipboard is blocked or missing, or the spec is too large to share, THEN THE SYSTEM SHALL say so in words and, for a blocked clipboard, show the link in a read-only text field, selected, with a label, so it can be copied by hand.

35.7 WHEN `summon.html` opens with `#spec=<payload>` that decodes to a spec that the form can show, THE SYSTEM SHALL fill the form from it (name, lifespans, motif and palette) as the visitor's own picks, and SHALL show the line "Shared with you: <name>. Press Raise it to make it on this device." in the page flow, above the form. The name SHALL be set as text only, never as markup.

35.8 THE SYSTEM SHALL NOT raise by itself for a shared link, whatever else the address says: it SHALL NOT call the ritual, SHALL NOT write `localStorage` or `sessionStorage`, SHALL NOT open IndexedDB and SHALL NOT register a worker, until the visitor presses "Raise it". A `raise` parameter, the launcher's session intent and the address of a launcher name box SHALL have no effect on a shared link.

35.9 IF an app is already saved under the spec's id on this device, THEN THE SYSTEM SHALL say so in the same line and offer "Open it" (a link to `summoned.html?app=<id>`). Raising SHALL still need the visitor's click, and replaces the saved spec only then, as today (7.8).

35.10 THE SYSTEM SHALL remove the hash from the address bar (`history.replaceState`) when it reads it, whether or not it decodes, so a reload or a copied address shows the plain form. IF the payload does not decode, THEN THE SYSTEM SHALL show the plain default form.

35.11 THE SYSTEM SHALL keep "Copy share link" at least 44x44 px, with a visible focus ring and tokens only, add no new dependency, and use the one primary pill rule as before ("Raise it" is still the only primary pill). A share line style in `summon.css` is the only stylesheet change.

35.12 THE SYSTEM SHALL have tests, written first: unit tests for `share.ts` (a fast-check round trip over specs from `buildSpec`, the plain fallback, the size limits, broken input), for the copy button and the shared-link line on the page (including that a crafted `#spec` link writes nothing to `localStorage` or IndexedDB and starts no ritual until "Raise it" is clicked), and a Playwright case in `apps/launcher/e2e/crafted-link.spec.ts` for the same. Playwright is not run by the builder, so the run summary SHALL say so and list the e2e case added.


## Requirement 39: The raise is a finale

**User story:** As a judge, I want the moment the app is raised to be a show: the keys of the JSON fly into the frame, the frame fills the screen, and then it settles into its place.

A fifth juror asked for this. It amends 5.1, 5.4 and 17.2. The ritual keeps its bones, its beam and its three checks. It gains labelled chips and a full-screen hold.

### Acceptance criteria

39.1 WHEN "Raise it" runs with a valid spec and motion is allowed, THE SYSTEM SHALL fly one small labelled chip for each JSON key that builds a part of the frame, from the JSON panel into the frame slot that key builds: `"name"` into the top bar, `"copy"` into the headline, `"lifespans"` into the first card, `"stages"` into the second card and `"theme"` into the pill. Only a key the spec has gets a chip: `name` and `lifespans` always, `stages` when at least one lifespan has stages, `copy` and `theme` when the spec sets them. The chips fly in the same window as the bones.

39.2 THE SYSTEM SHALL write each chip as its key in quotes, as it is written in the JSON (`"lifespans"`), in `--t-caption`, with tokens only. A chip is `aria-hidden`, has no role and no tab stop, and takes no pointer events.

39.3 THE SYSTEM SHALL keep every chip and every bone inside the frame (the clip of 23.1 holds for both) and SHALL place them so that none is drawn over the app's title text, the name in the frame's top bar. A pure `clearOfBox` moves a landing point out of the title's box and keeps it inside its slot.

39.4 AFTER the frame is built, THE SYSTEM SHALL grow the frame from its place in its panel to fill the screen as a fixed overlay (about 500 ms), hold it there for about 1 second, and settle it back into its panel (about 450 ms). While the frame is grown, a placeholder of its old size keeps the panel from collapsing. After the settle the frame, the panel and the page have no leftover inline style, attribute or placeholder.

39.5 THE SYSTEM SHALL keep the three checks visible and readable throughout: while the frame is grown, the checks list is drawn as one row over the overlay on a solid `--surface` slab. It is the same list in the same place in the document, so its order, its `aria-live`, its glyphs and its words do not change, and every text pair keeps 4.5:1.

39.6 THE SYSTEM SHALL tick the checks while the frame grows and holds, and SHALL load the app into the frame after the frame has settled.

39.7 WHEN Escape is pressed, or the grown frame is clicked or tapped, THE SYSTEM SHALL end the hold at once and settle the frame. WHEN a check fails, THE SYSTEM SHALL settle the frame at once, without the hold. THE SYSTEM SHALL remove its key and click listeners when the finale ends, however it ends.

39.8 THE SYSTEM SHALL finish the whole ritual in about 3 to 5 seconds: the flight, the frame, the grow, the hold and the settle SHALL add up to no less than 3000 ms and no more than 5000 ms, and the waits of a run SHALL not exceed 5000 ms. This amends 5.4, which allowed 4 seconds. The three checks still tick within the grow and the hold.

39.9 WHERE `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL show no chips, no bones, no overlay and no hold: the end state appears at once, and no Escape or click listener is added.

39.10 THE SYSTEM SHALL NOT move focus into or trap focus in the overlay, and SHALL NOT change the role, name or order of anything in the page. The overlay and the chips use tokens only.

## Requirement 36: The page opens at the top

**User story:** As a judge on a laptop at 1440x900, I want the summon page to open at its top, with its header, not cut off.

A fifth juror found that after "Raise it" on the launcher the page opened scrolled about 30 px. The ritual centred the frame in the window at every width, which moved a page that was already in view. This amends 17.1.

### Acceptance criteria

36.1 THE SYSTEM SHALL NOT scroll the page by itself when `summon.html` loads, with or without a name and with or without a raise. At 1440x900, after a raise from the launcher, the first frame of the ritual SHALL show the page at scroll 0, with the header whole.

36.2 WHEN the ritual starts, THE SYSTEM SHALL scroll the frame into view only if less than 60% of the frame's height is inside the viewport. The decision SHALL be a pure function of the frame's top and height and the viewport height, `frameVisibility(rect, viewportHeight)`, which returns the visible part as a number from 0 to 1 and returns 0 for a box with no height. A frame that is 60% or more in view SHALL cause no scroll. The scroll, when needed, SHALL be smooth, and instant under `prefers-reduced-motion: reduce`.

36.3 THE SYSTEM SHALL keep the phone behaviour of 17.1: at 390 px, where the frame is below the form, it is scrolled into view when the ritual starts. The grown frame of 39.4 is fixed to the screen, so it needs no scroll at any width.

## Requirement 37: The check rows carry their numbers in text

**User story:** As a screen reader user, I want to hear "The core boundary holds (76 files checked)", not "( files checked)".

A fifth juror read the rows with `innerText` and got "( files checked)" and ": days left". The number lived only in the shadow root of `oss-ticker`, which neither `innerText` nor `textContent` reads.

### Acceptance criteria

37.1 THE SYSTEM SHALL write the number of a counted check (the files checked, the days left) as real text in the light DOM of its row, inside the sentence, visually hidden, so that `textContent`, `innerText` and the accessible name of the row read the whole sentence with its final number: "The core boundary holds (76 files checked)" and "The engine counted a first item: Passport: 3652 days left".

37.2 THE SYSTEM SHALL keep the moving digits `aria-hidden`: the `oss-ticker` element in the row is marked `aria-hidden="true"`, so the number is read once, from the real text, and never as a partial count.

37.3 THE SYSTEM SHALL keep the look of the row as it is: the ticker counts up to the true value, and the visually hidden text takes no room and is not drawn.

37.4 THE SYSTEM SHALL do the same under reduced motion, where the number is final at once, and SHALL leave a failed check as its one sentence with no number.

## Requirement 38: The gate stays green

38.1 THE SYSTEM SHALL keep every existing unit test green. A test that asserts an old behaviour (the list of ritual steps, the 4 second budget, the unconditional scroll, the row text read through the ticker's `value`) SHALL be updated in the same task that changes it and keep checking what it checked before.

38.2 THE SYSTEM SHALL update the expectations in `apps/launcher/e2e` that assert the old behaviour, and the run summary SHALL list each one changed or added. Playwright is not run by the builder.

38.3 THE SYSTEM SHALL pass `bun run test` and `bun run typecheck` after each of tasks 38 to 44. A failure only in the files of the parallel share-link work (its new module and its small change in `summon.ts`) is noted and does not block. None of those files is edited by this spec, and this spec makes no change to `summon.ts`.


## Requirement 40: The finale grows the real app

**User story:** As a judge, I want the full-screen finale to show the app I raised, with its candle burning or its ghost card, not a grey wireframe, and I do not want a blank frame between the finale and the app.

A sixth juror saw the grown frame draw the skeleton (dashed grey slots) and then a blank frame for about 0.4 s before the app appeared, because the app was saved and loaded only after the frame had settled. This amends 39.4 and 39.6: the app is loaded before the grow, not after the settle.

### Acceptance criteria

40.1 WHEN "Raise it" runs with a valid spec, THE SYSTEM SHALL compute the three checks before it writes anything. IF all three pass, THEN it SHALL, in the frame step (beside the 400 ms wait of `RITUAL_TIMINGS.frame`), save the spec and load `summoned.html?app=<id>` into the frame's iframe, so the load starts before the grow. The checks are still drawn one by one (39.6) and each row still ticks only after its check has passed, because the result is already known when the row ticks.

40.2 THE SYSTEM SHALL keep the loading iframe out of sight and out of reach until the app is ready: fully transparent, without pointer events and `inert`, with the skeleton still drawn under it. The iframe SHALL be the one element that stays in the frame from then on, never reloaded and never replaced.

40.3 THE SYSTEM SHALL treat the app as ready when its document has at least one item and every item has drawn its motif (a candle, a ghost or an hourglass with its SVG in the shadow root of `oss-decay`). THE SYSTEM SHALL wait for that, polling at most every 50 ms after the iframe's `load`, and SHALL stop waiting 4000 ms after `load` and go on, so a frame that never draws cannot hold the ritual. A page that cannot be read (another origin) counts as ready.

40.4 WHEN the app is ready, THE SYSTEM SHALL show it (the iframe becomes opaque, the frame gets `data-app="ready"`) and only then start the grow. THE SYSTEM SHALL therefore never grow the skeleton: the grown frame shows the real app, with its samples (the burning candle, the ghost, the hourglass, and the ghost card), at every frame of the grow, the hold and the settle.

40.5 THE SYSTEM SHALL leave no moment after the settle in which the frame shows neither the skeleton nor the app: the iframe is already loaded and drawn when the grow starts, and the skeleton is removed only at `running`, after the settle (7.1, 9.4).

40.6 WHILE the finale runs, the iframe SHALL stay `inert` and take no pointer events, so a click on the grown frame reaches the frame and ends the hold (39.7), and no focus enters the app (39.10). WHEN the app starts (`data-state="running"`), THE SYSTEM SHALL make the iframe interactive.

40.7 IF a check fails, THEN THE SYSTEM SHALL save nothing, load nothing and keep the finale as 39.7 states (the skeleton frame settles at once). IF the frame cannot be loaded, THEN THE SYSTEM SHALL show the three rows as they settled, add the error note of 7.1 and not start the finale.

40.8 THE SYSTEM SHALL keep the steps in this order for a run that passes: `flying`, `framed`, `saved`, then the `finale:*` steps with the three `check:*` steps, then `running`. The three `finale:*` steps still appear once each, in order, and after `saved`.

40.9 WHERE `prefers-reduced-motion: reduce` is set, THE SYSTEM SHALL show the end state at once as today: no finale, no wait except the readiness of 40.3, which is not motion, and the same order of `saved` before the checks.

40.10 THE SYSTEM SHALL keep the whole ritual within 3 to 5 seconds when the app is ready within the 400 ms frame step (39.8). A slower app extends the frame step by its own load time, never beyond the 4000 ms of 40.3 after `load`.

## Requirement 41: A check row shows its final number or "Checking..."

**User story:** As a judge watching the ritual, I do not want to read "326 days" or "176 files" and then see a different number.

A sixth juror caught the rows mid-count: the tickers counted up, so a row said "326 days left" before it said "3652 days left". This amends 12.6 for the check rows and replaces 37.1 to 37.4 for them.

### Acceptance criteria

41.1 UNTIL its check has a final result, a row SHALL show the neutral line "Checking..." (the open ring glyph, `--text-2`) and no digit of its own count. A row that has not started yet shows the same line.

41.2 WHEN a check settles, THE SYSTEM SHALL write its whole sentence with its final number as plain text in the row ("The core boundary holds (197 files checked)", "The engine counted a first item: Passport: 3652 days left"), at once. THE SYSTEM SHALL NOT count up, tween or animate the number in the row, so no partial count is ever drawn.

41.3 THE SYSTEM SHALL NOT put an `oss-ticker` or a visually hidden copy of the number in a check row. The number is read once, from the row's own text (`textContent`, `innerText` and the accessible name agree).

41.4 THE SYSTEM SHALL do the same under reduced motion, and SHALL leave a failed check as its one sentence with no number, and the rows after it as "Not run".

41.5 THE SYSTEM SHALL cover this with a test that samples every row's text at each step of a run and finds in it either no digit of the count or the final number, never anything else.

## Requirement 42: Room for the raised app

**User story:** As a judge on a laptop, I want to open the raised app full screen with one click.

### Acceptance criteria

42.1 WHEN the app is running, THE SYSTEM SHALL show a link "Open full screen" next to "Open in its own tab" in the actions under the frame, with the address `summoned.html?app=<id>`. It opens in the same tab, so the app fills the window. WHEN the ritual starts or resets, THE SYSTEM SHALL hide it, together with "Open in its own tab".

42.2 THE SYSTEM SHALL style it as the quiet link that "Open in its own tab" is (not a primary pill, 44 px or more, a visible focus ring, tokens only), and SHALL keep one primary pill on the page ("Raise it").

42.3 THE SYSTEM SHALL leave the form, the JSON panel and the layout of the three panels as they are, so both stay reachable after a raise, and SHALL write nothing to storage when the link is shown or followed.

## Requirement 43: The gate stays green

43.1 THE SYSTEM SHALL keep every existing unit test green. A test that asserts an old behaviour (the step order with `saved` last, the loading of the app after the settle, tickers in the check rows, the "Waiting" line, the `.sr-only` number) SHALL be updated in the same task that changes it and keep checking what it checked before.

43.2 THE SYSTEM SHALL update the expectations in `apps/launcher/e2e/summon.spec.ts` that assert the old behaviour, and the run summary SHALL list each one. Playwright is not run by the builder.

43.3 THE SYSTEM SHALL pass `bun run test` and `bun run typecheck` after each of tasks 45 to 49. A failure only in the files of the parallel Warranty Wraith, bone-forge template, core schema or launcher page and hero runs is noted and does not block. This spec edits only `apps/launcher/src/summon/*` and `apps/launcher/e2e/summon.spec.ts`.


## Requirement 44: A place to keep it

**User story:** As a visitor who raises "Passport", I want the app to know where each passport is kept, so a raised app differs from another by more than its motif and palette.

A seventh juror found that raised apps differ only by motif and palette. This requirement gives a raised app one more field, driven only by the spec: the bone-forge template app has no word of it.

### Acceptance criteria

44.1 THE SYSTEM SHALL add one optional text field to the summon form, labelled "Where is it kept" with a hint that says it is optional and takes up to 6 places separated by commas ("Hallway, Kitchen, Garage"). The label SHALL be tied to the field with `for` and `id`, and the hint and any error SHALL be tied with `aria-describedby`. The field is not required, and an empty field leaves the built spec as it was before this requirement.

44.2 THE SYSTEM SHALL provide `parsePlaces(text)` in `build-spec.ts`. It SHALL be pure and SHALL split the text on commas, trim each part, drop blank parts, and drop a part whose option value (its folded slug) repeats an earlier one, keeping the first spelling. It SHALL NOT cut the list, so `buildSpec` can report a list that is too long.

44.3 THE SYSTEM SHALL accept an optional `places` list (an array of strings) in the `buildSpec` input. WHEN the list has 1 to 6 places, THE SYSTEM SHALL add to the entity an optional `enum` field with key `place` and label "Where", whose options are the places in order (value: the folded slug of the label, or `place-<n>` when the label has no usable letters or digits; label: the place as typed), and SHALL set `entity.summaryFields` to `["place"]`. Because the generic card, row and add sheet read the spec's fields and `summaryFields`, a raised app shows the place on its cards and in its add sheet with no code of its own.

44.4 WHEN `places` is absent or empty, THE SYSTEM SHALL build exactly the spec it built before: no `place` field and no `summaryFields`.

44.5 IF `places` is not an array of strings, has more than 6 entries, or has an entry that is blank or longer than 40 characters, THEN THE SYSTEM SHALL return an issue `places: <message>` ("Use 6 places or fewer.", "Each place needs a name of 40 characters or fewer.") and no spec. The form SHALL show that issue next to the field with `aria-describedby`, and "Raise it" SHALL be disabled, as for any other field (2.6).

44.6 THE SYSTEM SHALL show the field and its result in the live JSON like every other input (4.1), and the spec SHALL pass `parseBoneSpec`.

44.7 THE SYSTEM SHALL let a preset carry a list of places. Passport carries "Drawer, Safe, Travel bag", Gym pass "Wallet, Gym bag", Sourdough starter "Fridge, Counter" and Car inspection none. WHEN a preset chip is activated, THE SYSTEM SHALL set the field to the preset's list (or empty), and SHALL treat the field as not changed by the visitor again.

44.8 WHEN the visitor types in the name field, THE SYSTEM SHALL empty the places field unless the visitor has edited it since the last preset chip, so a preset's places are not carried onto a thing of the visitor's own. The input is updated in place, so focus is not lost. This follows 20.1.

44.9 WHEN a shared link (35.7) fills the form from a spec that has a `place` field of kind `enum`, THE SYSTEM SHALL fill the places field with the labels of its options, so raising from the form keeps them. `places` is a pure function of the spec (`placesOf(spec)`, in `build-spec.ts`), and it SHALL return an empty list for a spec with no such field.

44.10 THE SYSTEM SHALL NOT add a string, a key or a branch to the bone-forge template, to `packages/ossuary-core` or to any app for this. The only new words are in the launcher's summon module, and `place` is a key of the built spec.

## Requirement 45: Copy that reads naturally

**User story:** As a visitor who typed "Smoke alarm battery", I do not want "Add Smoke alarm battery" and "No Smoke alarm battery yet.", which read as machine-made.

This amends 3.7 and 20.4.

### Acceptance criteria

45.1 THE SYSTEM SHALL build the copy of every spec with the same three strings, whatever the name: `copy.addLabel` "Add one", `copy.emptyTitle` "Nothing here yet" and `copy.emptyBody` "Add your first one to watch it count down." (no full stop after the title).

45.2 THE SYSTEM SHALL keep the strings in the spec's `copy` fields, so the template app reads them from the spec and the JSON shows them. The name is still the wordmark and the spec `name`, and it no longer appears in the copy.

45.3 THE SYSTEM SHALL keep the summon page's frame skeleton in step: its pill shows the spec's `copy.addLabel`.

45.4 THE SYSTEM SHALL keep every copy string within the schema's text limit and free of domain words.

## Requirement 46: Samples are kept somewhere

**User story:** As a visitor who raised "Passport" with places, I want the three samples to show a place, so the cards read as real ones at once.

This extends 16.2 and 21.

### Acceptance criteria

46.1 WHEN the spec has a `place` field (44.3), THE SYSTEM SHALL give the three samples of `buildSamples` the options in order, the first sample the first option, the second the second and the third the third, wrapping back to the first when there are fewer options than samples. With no `place` field, the samples are as they were.

46.2 THE SYSTEM SHALL keep `buildSamples` pure and deterministic, and keep every other property of 16.2, 16.3 and 21 (the stages reached, every required field filled, the names).

46.3 THE SYSTEM SHALL use the exported `PLACE_KEY` of `build-spec.ts` to find the field, so the key is written in one place.

## Requirement 47: The gate stays green

47.1 THE SYSTEM SHALL keep every existing unit test green. A test that asserts the old copy ("Add <name>", "No <name> yet.", "Add your first <name>.") SHALL be updated in the same task that changes the copy and keep checking what it checked before (the copy sits in the spec and follows the schema).

47.2 THE SYSTEM SHALL update the expectations in `apps/launcher/e2e` that read the old add label, and the run summary SHALL list each one changed or added. Playwright is not run by the builder.

47.3 THE SYSTEM SHALL pass `bun run test` and `bun run typecheck` after each of tasks 50 to 53, and keep `bun run hook:boundary` and `bun run hook:spec` green. This spec edits only `apps/launcher/src/summon/{build-spec,presets,samples,summon,look}.ts` with their tests, `apps/launcher/e2e` and `.kiro/specs/summon-an-app`. A failure only in `apps/warranty-wraith` (a parallel run) is noted and does not block.

47.4 THE SYSTEM SHALL state in the run summary that the bone-forge template app has no filter chips, so "filters" of the request are met only as far as the generic card line and add sheet show the place, and that a filter would need a core or template change outside this spec's paths.
