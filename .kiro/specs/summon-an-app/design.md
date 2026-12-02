# Design: summon-an-app

## Overview

The launcher gets two pages. `summon.html` holds the form, the live JSON, the ritual and a frame. `summoned.html` is a tiny host that mounts the bone-forge template app with a spec from `localStorage`. A pure `buildSpec` turns form input into a bone spec. The boundary rules move into a pure function that the script and the browser share. The hourglass motif gains a falling-sand interaction in core. No new dependency.

```
apps/launcher/index.html, src/page.ts       pill "Raise a new app", quiet remix link
apps/launcher/summon.html                   form, JSON, ritual, frame
apps/launcher/summoned.html                 hosts the template app for ?app=<id>
apps/launcher/src/summon/presets.ts         Passport, Gym pass, Sourdough starter, Car inspection; four palettes
apps/launcher/src/summon/build-spec.ts      buildSpec(input): { spec, issues }, pure
apps/launcher/src/summon/checks.ts          the three checks, as functions returning results
apps/launcher/src/summon/core-sources.ts    import.meta.glob of packages/ossuary-core, as raw text
apps/launcher/src/summon/ritual.ts          the choreography (bones, frame, ticks)
apps/launcher/src/summon/summon.ts          page wiring and rendering
apps/launcher/src/summon/saved.ts           localStorage read/write, validation on read
apps/launcher/src/summon/summoned.ts        entry for summoned.html
apps/launcher/public/summoned-sw.js         not committed; built by the PWA plugin (see Offline)
apps/launcher/e2e/summon.spec.ts            the flow, screenshots, offline, reduced motion
scripts/boundary-rules.ts                   checkBoundaryFiles(files, words), pure
scripts/check-boundary.ts                   reads the disk, calls the pure function
tools/bone-forge/template/src/app.ts        optional spec in AppDeps
apps/library-lich/src/app.ts                the same file as the template
packages/ossuary-core/src/ui/motifs/hourglass.ts, elements/oss-decay.ts   falling sand, drain, turn
packages/ossuary-core/src/ui/effects/       ported Magic UI effects (see "Ported effects")
apps/launcher/src/hero.ts                   the launcher hero: bone.json chip and three beams
```

Dependency direction holds. The launcher already imports core by relative path and reads bone specs of the apps. It now also imports the template app source. The template is not an app, and core imports nothing from the launcher.

## Components and interfaces

### `buildSpec` (launcher, pure)

```ts
type Unit = 'day' | 'week' | 'month' | 'year';
interface SummonInput {
  name: string;
  lifespans: { label: string; amount: number; unit: Unit }[]; // 1 to 4
  motif: 'candle' | 'ghost' | 'hourglass';
  palette: 'ember' | 'spectral' | 'slate' | 'verdigris';
}
function buildSpec(input: SummonInput): { spec?: BoneSpec; issues: string[] };
```

- **Id:** NFKD-fold the name, lower case, non-alphanumerics to `-`, trim `-`, cut to 40, and prefix `a-` if it does not start with a letter. An empty result becomes `thing`. A reserved id (`pantry-reaper`, `warranty-wraith`, `library-lich`, `launcher`, `summon`, `summoned`) is an issue, not a silent rename, so the form can tell the user.
- **Entity:** `name` (text, required) is the `titleField`. Each lifespan gets a date field `start_<n>`, required, labelled "Start date" or "Start of <label>" (Requirement 15.4).
- **Lifespan:** `{ id: slug(label) (with -2, -3 on a clash), label, startField, base: { type: 'duration', amount, unit }, stages }`.
- **Stages:** `days = amount * {1, 7, 30, 365}[unit]`. Candidates are `fresh` (first), `soon` at `max(1, ceil(0.25 * days))`, `urgent` at `max(1, ceil(0.07 * days))` and `dead` (last). A middle stage is kept only when its threshold is strictly below the previous kept one. Labels are plain words ("Active", "Ending soon", "Last days", "Ended"; "Fresh" before Requirement 15.5). A 1-day lifespan keeps `soon` at 1 and drops `urgent`.
- **Theme and copy:** the palette picks `accent`, `accentInk`, `accentTint`, `canvas` and `display` from the existing themes (`ember` is Pantry Reaper's, `spectral` Warranty Wraith's, `slate` the launcher's, `verdigris` the Library Lich theme). The motif comes from the input. The copy is the same for every name: "Add one", "Nothing here yet", "Add your first one to watch it count down." (Requirement 45; it was built from the name before).
- The output goes through `parseBoneSpec`. Its issues come back as `path: message`. Input errors (0 or 5+ lifespans, blank label, amount not a whole number from 1 to 999, unknown unit, motif or palette) are reported first and return no spec.

### The shared boundary function (`scripts/boundary-rules.ts`)

`checkBoundaryFiles(files: Record<string, string>, words: readonly string[]): string[]` holds the body of today's `checkBoundary` loop, over an object instead of `walk` and `readFileSync`: the domain-word check on every file, the app-or-tool import check on `.ts`, and the `Date`, DOM-module and DOM-global checks on the pure layers `src/engine/`, `src/schema/` and `src/ics/`, with comments stripped. It imports nothing from `node:`. Paths are relative to the core folder with `/`.

`scripts/check-boundary.ts` keeps `checkBoundary(coreDir)`: it walks the folder, reads each file, calls `checkBoundaryFiles` and keeps the same CLI output and exit code. `domain-words.ts` stays the node loader. The browser imports `domain-words.json` directly.

In the browser, `core-sources.ts` calls `import.meta.glob('../../../../packages/ossuary-core/**/*.{ts,css,json,md}', { query: '?raw', import: 'default', eager: true })` and strips the prefix. This puts the core sources into the `summon.html` chunk as text, about the size of the core. The page counts mentions with `files.filter(f => words.some(w => f.toLowerCase().includes(w)))`, over the words of the new name and labels.

### The three checks (`checks.ts`)

Each check is `(spec) => { ok: true, text } | { ok: false, text }`, with no DOM:

1. `parseBoneSpec(spec)`: "The spec is valid".
2. `checkBoundaryFiles(coreSources, domainWords)`: "The core boundary holds (N files checked)", plus "N core files mention <words>".
3. `evaluate(spec, item, now)` with every start field set to today, where `now` comes from the page's clock: "The engine counted a first item: Passport, 3652 days left".

The page passes the clock in. `checks.ts` and `build-spec.ts` never read it.

### The ritual (`ritual.ts`, `summon.ts`)

A state machine: `form` then `flying`, `framed`, `checking` and `running`, or `failed`. Steps run in order and each waits for its animation `finished` promise. A step is skipped when `matchMedia('(prefers-reduced-motion: reduce)')` matches, and the end state is drawn at once.

- **Bones:** 12 small `bone` glyphs (the core glyph) positioned from the JSON block with the Web Animations API, flying to slots in the frame skeleton (top bar, headline, two cards, pill) and snapping with a 6px settle. Total about 1.6 s. They are `aria-hidden`.
- **Frame:** a div with the spec's palette applied through `applyTheme`, so the skeleton already looks like the app. It draws its own skeleton, then swaps it for the iframe when the checks pass.
- **Checks:** a `<ol role="status">`. Each item holds a glyph and a sentence, ticks in 450 ms steps (total at most 1.4 s) and holds its result in words. A failed check stops the list.
- **End:** the iframe `src` is set to `summoned.html?app=<id>`, and focus moves to the frame heading after `load`.
- **Effects in the ritual:** `blurFade` brings in the three panels on load. `startDust` runs behind the page. A `createBeam` from the JSON panel to the frame runs while the bones fly and is stopped at `framed`. `borderBeam` runs on the frame from `framed` until `running`, then stops. `shimmer` is on "Raise it". Check 2 and check 3 write their numbers (the file count, the days left) into an `<oss-ticker>`, so the number counts up as the row ticks, within the 450 ms step. All of them are skipped under reduced motion (see "Ported effects").

### Saved specs and the summoned page

`saved.ts` writes `localStorage['ossuary:summoned:<id>']` as JSON and reads it back through `parseBoneSpec`; an invalid or missing value returns `undefined`. `summoned.ts` reads `?app=`, loads the spec, and calls the template's `mountApp(document.body, { clock, newId, spec })`. If there is no valid spec it shows an `oss-note tone="error"` with a link to `summon.html`. It registers the worker.

The iframe and the own-tab view are the same page on the same origin, so they share IndexedDB (`openStore` keys by spec id) and `localStorage`. Nothing leaves the machine.

### The template app takes a spec

`AppDeps` gets `spec?: BoneSpec`. In `mountApp` the first line is `const boneSpec = deps.spec ?? defaultSpec`, where `defaultSpec` is today's import renamed. The module-level `lifespanLabels`, `listed` use and `newItem` move inside `mountApp`, or take the spec as an argument, and `evaluateItem` takes it too. `main.ts`, `spec.ts` and `bone.json` do not change. `apps/library-lich/src/app.ts` is copied from the template again, so the scaffolded app and the template stay byte-identical, as they were when bone-forge made it.

### Offline for the summoned page

The launcher registers no worker and must not get one at the root, which an existing build test asserts. `summoned.html` registers `./summoned-sw.js` with `scope: './summoned.html'`. A worker scope is a URL prefix, so this controls only that page (the query does not count) and its frames, and not `index.html` or `summon.html`. The worker precaches `summoned.html` and the assets it loads (the script chunk, styles, fonts, icons), which makes the page, the template app and the stored data work offline. It is produced by the same Vite plugin the apps use. If the plugin cannot take a custom file name and scope, a small launcher-only plugin writes the file after the build, with a precache list from the bundle. Task 8.1 checks that first.

The spec lives in `localStorage` and the items in IndexedDB, so offline only needs the code. A first visit to `summoned.html` online precaches. The summon page itself has no worker, so it needs the network on first load, like the launcher.

### The hourglass interaction (core)

`hourglass.ts` already draws the sand from `fraction`. Added:

- A falling stream: three grain circles in the neck, animated down with staggered delays (a CSS keyframe on `transform`, 1.2 s, infinite). They are inside the SVG, in the sand colour, hidden by default and shown for `:host([idle])` and `:host(:hover)`. They are never drawn for `dead`.
- A first-load drain: the same hook as the candle burn-down. The top-sand height goes from full to `fraction` and the bottom from empty, 1.2 s `--ease-out`, 50 ms stagger.
- A turn: a `pointerup` on the glass sets `data-turn`, rotates the SVG 180 degrees over `--dur-4` and replays the drain from full. A second press turns it back. The element re-computes nothing and emits no event, so the item, number and stage do not change.
- Reduced motion: the existing token rule sets durations to 0 and the keyframes are removed, so the glass is drawn still at its fraction. The pointer handler returns early.

The glass stays `aria-hidden` with no role, no `tabindex` and no `cursor` promise beyond `pointer`. No information depends on it.

## Ported effects (core)

The owner wants the summon moment to be the wow of the entry, using effects from [Magic UI](https://magicui.design) (MIT). Magic UI ships React and Tailwind. This project has neither, so each effect is **ported**: the same idea and the same mechanism (for example the offset-path light of BorderBeam, the animated gradient coordinates of AnimatedBeam), rewritten as plain TypeScript and CSS. No Magic UI, React, Tailwind or motion package is installed or copied. The look is the crypt and bone assembly: bone (`--text`), ember (`--motif-flame`, `--glow-urgent`, `--accent` in the crypt) and sand (`--motif-moon`). Nothing is a generic glow.

```
packages/ossuary-core/src/ui/effects/
  motion.ts          reducedMotion(), isCrypt(), onModeChange(cb): shared guards (no effect reads matchMedia itself)
  effects.css        one shared sheet (tokens only), imported once by each page and adopted by the elements
  border-beam.ts     borderBeam(box, opts): Effect
  shimmer.ts         shimmer(pill, opts): Effect
  beam.ts            beamPath(a, b, opts): string (pure), createBeam(opts): BeamHandle
  ticker.ts          <oss-ticker value>, springEase(t) (pure)
  blur-fade.ts       blurFade(els, opts): Effect
  spotlight.ts       spotlight(card, opts): Effect
  dust.ts            seedDust, stepDust (pure, injected rng), startDust(host, opts): Effect
  index.ts           re-exports
  *.test.ts          one per effect, next to it, plus credits.test.ts
```

**Credit.** The first lines of every ported `.ts` file are a comment of this form, and `credits.test.ts` checks it:

```ts
// Ported from Magic UI BorderBeam (https://magicui.design, MIT, (c) Magic UI) to plain TypeScript and CSS.
```

`design/DESIGN.md` gets a section "Effects" with the same credit, the table of effects below and the rules of this section (task 11.8).

**Shared rules.** `type Effect = { stop(): void }`. `stop()` removes every node, listener, observer and frame request the effect made, and is safe to call twice. Every effect starts from `reducedMotion()` and, where it is crypt-only, `isCrypt()`, so a test can control both. Under `prefers-reduced-motion: reduce`, `tokens.css` already zeroes the `--dur-*` tokens and sets `animation: none !important`. The effects do not rely on it: they check in script as well, because some of them run on `requestAnimationFrame`, SMIL or canvas, which CSS does not stop. Every effect's own nodes are `aria-hidden="true"` and `pointer-events: none`.

### Effects and their API

| File | API | Mechanism | Reduced motion | Used on |
|---|---|---|---|---|
| `border-beam.ts` | `borderBeam(box, { size = 64, duration = 3200, delay = 0, from = 'var(--motif-flame)', to = 'var(--accent)' }): Effect`. `from` and `to` take a token reference. | Appends an `aria-hidden` layer that fills the box and has the box's `border-radius`. A mask of `border-box` minus `padding-box` (a 1.5px ring) shows a small element with a gradient, moved around the ring by `offset-path: rect(0 auto auto 0 round <radius>)` and `offset-distance` 0 to 100% (infinite, linear). Same technique as Magic UI. | Draws nothing, adds no layer. | Summon frame while the ritual runs. `stop()` when the app starts. |
| `shimmer.ts` | `shimmer(pill, { duration = 3600 }): Effect` | Marks the pill `data-shimmer` and adds a clipped, `aria-hidden` sweep layer *behind* the label: a skewed band in `--ink-hover` moving left to right, then rest. The pill's own `--ink` and `--on-ink` are untouched. | No layer. | "Raise a new app", "Raise it". |
| `beam.ts` | `createBeam({ container, from, to, curvature = 40, duration = 2600, delay = 0, anchor = 'auto' }): { refresh(): void; stop(): void }` and the pure `beamPath(a, b, { curvature, anchor }): { d: string; length: number }` | Inserts one `<svg>` the size of `container`, with a still path (`--line-strong`) and a second path stroked by a `linearGradient` in user space. The gradient's `x1`/`x2` (or `y1`/`y2`) are animated with SMIL `<animate>`, which is how AnimatedBeam moves its pulse. The pulse colours are `--accent` and `--motif-flame-core`, with transparent ends. | The still path only, no `<animate>` and no gradient pulse. | Summon page, JSON panel to frame. Launcher hero, chip to each card. |
| `ticker.ts` | `<oss-ticker value="3652" duration="700" start="0">`, `springEase(t)`, and the event `oss-ticker-end` | A custom element. It writes a visually hidden `<span>` with the final value at once, and an `aria-hidden` span for the digits, which `requestAnimationFrame` moves along `springEase` (a critically damped spring, clamped so the shown value never exceeds the final one). The last frame sets the exact text. | Shows the final value at once, no frame. | Check 3 (days left) and check 2 (file count). |
| `blur-fade.ts` | `blurFade(els, { delay = 0, step = 60, duration = 600, rise = 8, blur = 6 }): Effect` | One `element.animate` per element (opacity 0 to 1, `filter: blur(6px)` to `none`, `translateY(8px)` to 0), `fill: 'backwards'`, `easing: var(--ease-out)` value, delay `delay + index * step`. Without script, or after it ends, the element has no style of its own. | No animation; the content is in place at once. | Launcher intro and cards. Summon form, JSON and frame panels. Never inside an app's item list. |
| `spotlight.ts` | `spotlight(card, { size = 220 }): Effect` | Adds an `aria-hidden` layer. On `pointermove` with `pointerType` `mouse` or `pen`, it sets `--spot-x` and `--spot-y` (the pointer in the card's box) and the layer paints `radial-gradient(circle <size>px at var(--spot-x) var(--spot-y), color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%)`. It fades in on `pointerenter` and out on `pointerleave`. The layer is below the text. | No layer. | The three launcher cards. The card's hover state resets its tilt, so the pointer maps to the box without a matrix. |
| `dust.ts` | `startDust(host, { count = 40, seed }): Effect`, the pure `seedDust(count, rng): Speck[]` and `stepDust(specks, dt, w, h): Speck[]` | One `<canvas aria-hidden>` fixed behind the page (`z-index: 0`, content above it, `pointer-events: none`). `count` is clamped to 60. Specks drift at 4 to 12 px/s with a slow sideways sway, wrap at the edges, and are drawn as 1 to 2 px dots in `--text` (bone) with about one in six in `--motif-flame` (ember), alpha 0.08 to 0.35. The loop stops on `visibilitychange` to hidden and resumes on visible. The canvas is sized to the viewport, with the pixel ratio capped at 1.5. | Draws nothing, adds no canvas. | Launcher and summon page, crypt only. |

**Crypt only (dust).** `isCrypt()` reads `<html data-mode>`: anything other than `light` is the crypt, matching `tokens.css`, which declares the crypt on `:root`. `startDust` subscribes with `onModeChange`, a `MutationObserver` on that attribute, because `setMode()` only sets the attribute. In light it removes the canvas and cancels the frame request. Back in the crypt it makes the canvas again.

**Contrast of the shimmer.** The sweep is `--ink-hover`, the colour the pill already takes on hover, which `design/DESIGN.md` has checked against `--on-ink` in both modes. So the label is never below the hover contrast. A unit test blends the brightest frame and checks 4.5:1 in both modes.

**Gradient and "no gradients in art".** `design/DESIGN.md` section 8 bans gradients inside art. Beams, the border beam, the spotlight and dust are light, not art, and `DESIGN.md` says so in its Effects section.

**Entrance and "words never fade in".** Section 5 of `DESIGN.md` says item cards never fade in. `blur-fade` is for page chrome (the launcher and the summon panels) and ends in 600 ms plus the stagger, which at most is about 1 s for the launcher. axe runs after it, and the e2e tests wait for the `finished` promise or use reduced motion.

**Tests.** Pure functions first: `beamPath` (anchors `auto` picks the facing sides on both axes; a straight and a curved case; the path starts and ends on the edges), `springEase` (0 at 0, 1 at 1, monotone after the clamp, never above 1 after the clamp), `seedDust` (never more than 60, the same rng gives the same specks), `stepDust` (stays in bounds, deterministic). Then jsdom-style DOM tests with a stub for `matchMedia`, `ResizeObserver` and `requestAnimationFrame`: the end state under reduced motion, `aria-hidden` on every layer, hidden text on the ticker, `stop()` leaves nothing behind, dust removes its canvas in light and returns in the crypt. `credits.test.ts` reads every `effects/*.ts` that is not a test and checks the first line and the absence of domain words and colour literals (`#` followed by hex digits, `rgb(`, `hsl(`).

## The launcher hero

`apps/launcher/src/hero.ts` builds the hero from the cards and exports `mountHero(root, cards)`. `page.ts` calls it. The page keeps one `h1` and one primary pill.

Markup, inside `main.launcher`:

```
.intro      h1 "Everything expires. Know when."
            p.lede  <span.stakes>The milk you poured out. The TV that died a week after its warranty. The library fine.</span>
                    " One JSON bone spec turns any lifespan into a local-first countdown app. These three share every bone."
.cta        a.pill "Raise a new app" (shimmer)   a.quiet "How remixing works"
figure.hero span.chip "bone.json"   figcaption "One spec, three apps"   (the beams are an aria-hidden svg in .hero)
ul.apps     three cards (spotlight, blur-fade)
```

The stakes line is plain text in a `span`, not an image or a canvas. The chip is a `span`, not interactive. The beam svg is made by `createBeam` three times with the chip as `from` and each card's `.art` as `to`, sharing one container (`.launcher`), so one `ResizeObserver` per beam sees any change.

**Beam endpoints at 1440x900.** The grid is two columns: words and pill on the left, the apps on the right. The chip sits at the top of the apps column, centred over the three cards (the `hero` figure is a grid item that spans the `apps` column, row above the cards). Each beam runs from the bottom of the chip to the top edge of its card, so the three form a fan. The cards keep their staggered heights, and `anchor: 'auto'` follows them. The pill is on the left under the lede, in the first 900 px: the h1 is 136 px, the lede with the stakes line about 140 px, the pill 52 px, and the whole block is centred in `100dvh - 72px`.

**Beam endpoints at 390x844.** One column, in this order: h1, lede, chip, cards, pill. The chip is left-aligned, 44 px tall, over the cards. Each beam runs from the chip's bottom edge down a left rail to the left edge of its card, as a vertical curve (`anchor: 'auto'` picks the vertical axis because the cards sit below the chip). Budget in the 844 px height: app bar 56, h1 88, lede with the stakes line at `--t-label` size 5 lines of 20 = 100, chip 44, three cards at 96 each with 8 px gaps = 304, pill 56, the quiet remix link 44, spacing 16 x 4 = 64, safe area 16: 772. The phone card gets `min-height: 96px` (the art 80 px wide, the blurb on one line with ellipsis) so it fits, and the e2e tests assert that the bottom of the pill is within the viewport. If a longer stakes line ever breaks the budget, the lede shrinks first, never the pill or the targets (44 px stays).

**Dealt cards and beams.** The tilt exists only at 900 px and wider and is off under reduced motion. `createBeam` measures with `getBoundingClientRect`, which includes the tilt, so the end points sit on the rotated top edge. A card that hovers loses its tilt and lifts 4 px, and the beam refreshes on `transitionend`.

**Reduced motion and light.** The beams are still lines (`--line-strong`), the dust is gone (light) or absent (reduced motion), the entrance is skipped and the cards do not tilt. The stakes line, chip, caption, cards and pill are the same.

**Pill.** The "Raise a new app" pill is `a.pill` (the one primary), with `shimmer` applied to it. "How remixing works" is a quiet `link` and is placed beside it on desktop and under it on a phone, within the 44 px target rule.

## Data models

- `SummonInput` and the built `BoneSpec` above.
- `localStorage['ossuary:summoned:<id>']`: the spec as JSON. Items are in IndexedDB under the spec id.
- Palettes: `{ id, name, theme }`, four entries copied by reference from the existing bone specs (the launcher already imports them for the cards).
- Presets: `{ name, lifespans, motif? }`. Passport is 10 years, Gym pass is 1 year with a 1-month freeze window, Sourdough starter is 7 days (feed) and 90 days (jar), Car inspection is 1 year and 30 days to book. Each is at most 4 lifespans and valid.

## Error handling

- Form errors show next to their field; "Raise it" stays disabled until there are none.
- A spec that fails validation shows each issue in the JSON status region and cannot be raised.
- A failed check stops the ritual on its row with the reason in words and leaves the form editable.
- `summoned.html` with no or invalid spec shows an error note with a link back to the summon page.
- `localStorage` unavailable (blocked): the page still runs, says that the app cannot be kept on this device, and the frame works for this visit with the spec held in memory.
- A worker that fails to register is ignored, as in the apps.

## Testing strategy

- `build-spec.test.ts`: every preset valid; id slugs (case, accents, symbols, empty, long, leading digit, reserved); 1 to 4 lifespans and the issues for 0 and 5; each unit; stage scaling for 1 day, 3 days, 1 week, 1 year with falling thresholds, with fast-check on random input; determinism; one issue per kind of bad input; every palette and motif builds a valid spec.
- `boundary-rules.test.ts`: clean files; app and tool imports; `Date` and DOM names in the pure layers but not in comments or tests; domain words on every file type; and the result of `checkBoundary(core)` is still empty and equal to `checkBoundaryFiles` over the same files read by hand. The existing `check-boundary.test.ts` stays green.
- `checks.test.ts`: each check passes for every preset; a spec with an unresolved field fails the engine check; the boundary check fails on a doctored source map; the mention count is 0 for every preset and nonzero for a doctored source.
- Template `app.test.ts`: `mountApp` with a spec that is not `bone.json` shows its name, labels and add label, adds an item and lists it; two mounts in one document keep separate state; no spec still uses `bone.json`. The template's existing tests and `template.test.ts` stay green.
- `oss-decay` hourglass tests: grains are present and run on hover and on `idle`, not for `dead`; the first-load drain sets full then the fraction; a press turns the glass and replays the drain and changes no value; reduced motion draws it still.
- Effects tests and `hero.test.ts`: see "Ported effects" (Tests) and "The launcher hero". The hero test checks the stakes line text, the chip, three beams that end on three cards, one primary pill and the still end state under reduced motion.
- e2e `summon.spec.ts`: launcher, "Raise a new app", pick Passport, see the JSON and "Valid bone spec", "Raise it", the three checks tick, add an item in the frame, reload and find it, open its own tab, go offline and reload it. Screenshots at 1440 and 390 in `docs/screenshots`. A reduced-motion run, axe at both sizes and both modes, and the network guard. Launcher and build tests updated for the new pill, pages and worker.

## Decisions and alternatives

- **Pure builder with `{ spec, issues }`** rather than throwing, so the form shows issues live and tests assert on them.
- **Id from the name, reserved ids as an issue** rather than a random id, so the same name reopens the same app and a clash with a built-in app is visible.
- **Stages by percentage of the duration** rather than fixed day counts, so a 7-day and a 10-year lifespan both read sensibly.
- **Four palettes from existing themes** rather than a free colour picker, because those themes are proven by the contrast tests in both modes.
- **Boundary function over a file map** rather than a second copy of the rules in the browser, so the script and the page cannot disagree. The cost is the core sources in the summon chunk.
- **Sources as raw text only** for the check. The page never evals or runs them.
- **Template app with an optional spec** rather than a launcher-only app, so what runs in the frame is what bone-forge scaffolds.
- **Worker scoped to `summoned.html`** rather than a root worker, which would take over the launcher and break the existing rule that the root has no worker.
- **Pointer-only hourglass press, no keyboard control**, because it is decoration and a second focus stop per card would add noise. Adding a button later would not change the core.
- **Effects ported into core, not installed.** Magic UI is React and Tailwind. A port keeps the mechanism, adds no dependency and lets every effect read the crypt tokens. The cost is a handful of small files and their tests, each with the Magic UI credit.
- **Reduced motion checked in script as well as CSS**, because the beam pulse (SMIL), the ticker (frames) and dust (canvas) are not stopped by the `animation: none` rule.
- **Hero beams end on measured card boxes**, not hard-coded points, so the dealt heights, the tilt and the phone column all work from one rule.

## Juror fixes (Requirements 14 to 18)

A juror raised an app from the launcher and found five faults. Each note below says where the change goes and why.

### 14. Honest mention count (`checks.ts`, `ritual.ts`)

`ownWords(spec)` drops the words of a new exported `GENERIC_WORDS` set (name, item, date, day, week, month, year, start, started, lifespan, stage, ends, soon, last, alarm, domain, app, thing, and their plurals `items`, `days`, `weeks`, `months`, `years`, `stages`, `alarms`) before `coreMentions` builds its regex. The match stays whole-word and case-insensitive. `coreMentions` returns `{ count, words, files, text }` as now, and `text` is "No distinctive words to look for" when `words` is empty, otherwise "N core files mention <words>". The ritual draws the mention line as its own `span.check-sub` with a `data-mention` of `clear` (count 0, tick glyph `toneGlyph('fresh')`) or `some` (neutral glyph `toneGlyph('steady')`, an open ring, plain words). Never the alert glyph, because it is not a failure. The word list is a set in `checks.ts`, not in core, because it describes the skeleton's own vocabulary as seen from the launcher.

### 15. Custom names (`summon.ts`, `build-spec.ts`, `presets.ts`)

- *Chip state.* The form keeps `pressed: string | undefined`. A click on a chip sets it, any `input` on the name field clears it. `refresh()` sets `aria-pressed` from `pressed` alone, replacing the old comparison of the whole form with the preset.
- *Follow the name.* The form keeps `followName: boolean`, true at start and after a chip whose first label equals its name. A name `input` copies the (trimmed to 60 characters) name into row 1 while `followName` holds, and edits to row 1's label set it false. Only the label input of row 1 is re-synced in place, so focus is not lost while typing.
- *Default labels.* `nextLabel(used)` returns the first of "Renewal", "Reminder", "Grace period", "Review" not in `used` (case-insensitive). With at most 3 added rows and 4 names, one is always free.
- *Date field labels.* `buildSpec` writes "Start date" for one lifespan and "Start of <label>" for more. "Start of" was chosen over "<label> from" because it reads right for every label ("Start of Renewal", "Start of Grace period", "Start of Membership") where "<label> from" breaks on "Discard by from". The preset label "Discard by" becomes "Discard" so it reads after "Start of".
- *First stage.* The label of the `fresh`-tone first stage changes from "Fresh" to "Active". The stage id stays `fresh`, so thresholds, tones and saved specs do not change.

### 16. Samples (`samples.ts` new, `summoned.ts`)

`buildSamples(spec, today: IsoDay): Item[]` is pure. The engine owns calendar months, so lengths are measured with `evaluate`, never computed. The samples are: plenty (started today, all of it left), soon (aimed at half the threshold of the last stage before `dead`) and dead (aimed at 3 days past the end). For the last two, a start day is guessed from the length measured today and then searched outward up to 40 days until `evaluate` puts the first lifespan in the wanted stage, because a month or a year can skip a value when the start moves by one day. Every start field gets the same day. The shared `fillItem` (`item-fill.ts`, also used by check 3) fills the other fields: text with the sample's name, a number with its minimum, an enum with its first option. The names are the generic words "Plenty of time", "Ending soon" and "Already ended". `summoned.ts` passes `samples: (today) => buildSamples(spec, today)` in `AppDeps`. The template already seeds through `seedFirstVisit` keyed by spec id and shows the note with "Clear samples", so the template is not edited.

### 17. The ritual on desktop (`ritual.ts`, `summon.css`)

The width check around `scrollIntoView` goes: the frame scrolls to `block: 'center'` at every width, smooth unless reduced motion. `BONE_SIZE` goes from 28 to 44 and the glyph's start scale from 0.6 to 0.8. The keyframes become: start (turned, 0.8, invisible), 20% visible, 70% at the slot, up 6px and scale 1.35 (the "land"), then 100% at the slot, scale 1 (the settle). The duration stays `fly - 11 * STAGGER`, so the total stays 3.35 s. `summon.css` gives `.bone` a soft `--glow-soon` drop-shadow, and a slot that lights (`data-lit`) bumps from scale 1.04 to 1 over `--dur-4` `--ease-settle`, so the snap shows on the frame. Reduced motion draws no bones, as before.

### 18. Gate

Each task updates the unit tests that assert an old label in the same step. `apps/launcher/e2e/summon.spec.ts` is edited for the labels that change and the summary lists each edit. Playwright is not run by the builder.

## Second juror fixes (Requirements 19 to 26)

A second juror raised apps from the launcher and found seven faults. Each note says where the change goes and why.

### 19. The mention count and the tick (`checks.ts`, `ritual.ts`, `summon.css`)

`checks.ts` exports `MOTIF_ART: readonly string[]`, the paths the mention scan skips: the folder `src/ui/motifs/`, the file `src/ui/elements/oss-decay.ts` and any `*.test.ts`. `coreMentions` filters `Object.entries(sources)` with it before it tests a file. The comment above the list gives the reason: the motif registry and the art that draws the motifs name their own shapes (a candle's flame and smoke, the ghost's spirit, the hourglass's sand), so a word there is the art's vocabulary and not a domain word. The same holds for tests, which name their own helpers (a `fire` function in a test is not a fire extinguisher). The list is for the mention count only: `checkBoundary` still passes every file to `checkBoundaryFiles`, so a real domain word in motif art fails the boundary check as before. Only this list is excluded, which keeps the count honest for every other file (a word in `src/ui/elements/oss-item.ts` or `tokens.css` still counts).

In `ritual.ts` the boundary row settles with `data-state="ok"` when the count is 0 and `data-state="notice"` otherwise. For `notice` the row mark is `toneGlyph('steady')` (the open ring, the same neutral glyph as the sub line), and the sub line text gains " Reported, not a failure." The row text stays "The core boundary holds (N files checked)", because the rules did hold. `summon.css` gives `.check[data-state="notice"] svg` the muted `--text-3`, never the tick colour. The unit tests that expected `data-state="ok"` for a nonzero count change to `notice`. The e2e rows that wait for `data-state="ok"` on the boundary check only run for presets, which count 0.

### 20. Typed names (`summon.ts`, `build-spec.ts`)

`summon.ts` keeps `lengthTouched: boolean`, false at start and after a chip, true after an `input` on lifespan 1's amount or a `change` on its unit. A name `input` that sees `lengthTouched === false` writes `'1'` and `'year'` into row 1 and into its two controls in place (`rowControls[0]` now also holds the unit select). Only row 1 is reset, as the juror asked. `NEUTRAL_LENGTH = { amount: '1', unit: 'year' }` is one constant. In `buildSpec` the title field label is the literal "Name"; the typed name stays in `spec.name`, the wordmark and the copy.

### 21. Samples (`samples.ts`)

`sampleNames(name)` returns `["My x", "Spare x", "Old x"]`, where `x` is the trimmed name with its first letter lowered unless the second letter is also upper case. The names are cut to 80 characters. `buildSamples` calls it for the three `fillItem` texts. The old constant `NAMES` goes. Because the names come from the spec, the earlier test that asserted the domain is absent from the items is replaced by one that asserts the opposite.

### 22. Stage caps (`build-spec.ts`)

`stagesFor(days)` takes `Math.min(MAX_SOON, ...)` and `Math.min(MAX_URGENT, ...)` with `MAX_SOON = 90` and `MAX_URGENT = 7`, applied after the percentage and the floor of 1, then the existing "strictly below the previous kept stage" rule. A 7-day lifespan is unchanged (soon 2, urgent 1). A year gives 90 and 7 (it was 92 and 26). `samples.ts` already reads the threshold of the last stage before `dead`, so the ending-soon sample follows the cap (half of 7 is 3 days) with no change.

### 23. Bones in the frame (`ritual.ts`, `summon.css`)

The bones layer covers the whole grid, so a bone that grows to 1.35 near the bottom of the frame, or flies from the JSON panel below the frame on a phone, was drawn over the checks and the download button. `clipToFrame(page: Box, frame: Box): string` returns `inset(<top>px <right>px <bottom>px <left>px)` for the frame's box inside the page's box. `runRitual` sets it as `parts.bones.style.clipPath` just before the flight and `reset()` clears it. The beam from the JSON panel to the frame still shows the way the bones come from, and a bone appears as it enters the frame. Inside the frame the slots are inset by the frame's padding, so landing bones are never cut.

### 24. The raise bar (`summon.css`)

The sticky `.raise` rule moves into `@media (max-width: 899px)`. At 900 px and wider `.raise` is a plain block at the end of the form with a margin above it and no background. The form is a column of panels that scroll with the page, so the pill is reached by scrolling, and no choice is ever under it. The phone keeps the sticky bar with its fade. `summon.test.ts` reads `summon.css` and checks that no `position: sticky` applies outside the phone query. The e2e test hit-tests every motif and palette choice at 1440x900.

### 25. The word for the end (`schema/lifespans.ts`, `engine/evaluate.ts`, `ui/countdown.ts`, `ui/elements/preview.ts`, `ui/elements/oss-trace.ts`)

`lifespanSchema` gains `endWord: z.string().min(1).max(24).optional()`. `bone-spec.schema.json` gets the same property by hand, with the shape the generator writes (the builder may not run the generator). `LifespanEvaluation` gains `endWord?: string`, set with a conditional spread so specs without it produce byte-identical evaluations. `countdown.ts` exports `DEFAULT_END_WORD = 'Expires'` and `endClause(word, spoken, when)`, which returns the lower-case clause: with the default word "expires in N", "expires today" and "expired N ago" exactly as before; with another word "<word> in N", "<word> today" and "<word> N ago" ("due 3 days ago"). `expirySentence` and `expiresLine` call it, and `oss-trace` writes `${endWord ?? 'Expires'}` in its total line, so the trace total reads "Due Wed 18 Nov". A past-tense form of an arbitrary word cannot be built generically, so the word is kept as a noun phrase with "ago". `apps/library-lich/bone.json` sets `"endWord": "Due"` on its one lifespan. The template's `bone.json` and `app.ts` do not change, so `apps/library-lich/src/app.ts` stays identical to the template's. No domain word enters the core: the only literal is the default "Expires".

### 26. Gate

Each task updates the unit tests that assert the old behaviour in the same step. Playwright is not run by the builder, so the e2e edits (`apps/launcher/e2e/summon.spec.ts`, `apps/library-lich/e2e/library-lich.spec.ts`) are listed in the summary for the reviewer. The parallel `stage-alerts` work owns `packages/ossuary-core/src/alerts/` and the alerts control in the apps' `app.ts` files, and this spec edits none of them.

## Third juror fix: a fourth app from the launcher (Requirement 27)

A third juror wants to see a fourth app born without leaving the launcher. The hero gets a name box. The summon page learns to start from it. Nothing else in the ritual changes.

### The address (`apps/launcher/src/summon/params.ts`, new, pure)

```ts
export const NAME_MAX = 60;
export function cleanName(raw: string): string;                       // control characters out, trimmed, cut to 60
export function summonUrl(name: string): string;                      // 'summon.html' or 'summon.html?name=<encoded>&raise=1'
export function readSummonParams(search: string): { name: string; raise: boolean } | undefined;
```

`summonUrl` uses `encodeURIComponent` on the cleaned name, so the address is the same for every browser. A blank name gives `summon.html`, the old link. `readSummonParams` uses `URLSearchParams`, runs `cleanName`, returns `undefined` for a blank name, and `raise` is true only for the exact value `1`. Both the launcher and the summon page import this one file, so they cannot disagree. It reads no `window`, `Date` or storage.

### The launcher form (`page.ts`, `launcher.css`)

The `.cta` block holds `form.raise-box` (a native `<form action="summon.html" method="get">`, so it still works without script), then the quiet remix link.

```
.cta   form.raise-box
         label.raise-label  "Name a thing that expires"            (for = raise-name)
         div.raise-row      input#raise-name.name-box (maxlength 60, autocomplete off)
                            button.pill[type=submit] "Raise it"    (shimmer)
       a.quiet "How remixing works"
```

The submit handler cancels the native submit and calls `navigate(summonUrl(input.value))`. `navigate` is an option of `renderLauncher` (default `location.assign`), so a test sees the address without leaving the page. The native fallback would send `summon.html?name=&raise=1` for an empty name. The summon page treats a blank name as absent, so the fallback is harmless.

*First screen.* The old phone budget (design, "Beam endpoints at 390x844") had 772 of 844 px used. The label (20 px + 8 px gap) is the only addition, because the field and the pill share one row: 772 + 28 = 800. The pill keeps 56 px on a phone, the field matches it, and `.pill { width: 100% }` on a phone moves to the row's `button` so it only takes its own width (the field gets the rest, about 200 px at 390). On a desktop the row sits in the 392 px left column under the lede. The field is 52 px tall on a desktop (the height of the pill), `--surface-sunken`, a 1px `--line-strong` outline and `--r-sm`, like the text field of `design/DESIGN.md` section 6, with the focus ring. Placeholder text uses `--text-3` (5.9:1 on the crypt, 4.75:1 on the light canvas).

### The summon page (`summon.ts`)

`SummonDeps` gains `initial?: { name: string; raise: boolean }`. After the first `refresh()`, `renderSummon` sets `nameInput.value` and dispatches an `input` event, so the exact rules of typing apply (one code path: chip cleared, label 1 follows, length reset to 1 year). If `initial.raise` and `spec` is valid, it calls `raise()` once the document has loaded: at once when `readyState` is `complete`, otherwise on the window `load` event, in both cases on a timer of 0 so the first paint comes first. `stop()` cancels it. `startSummon` reads `readSummonParams(location.search)`, passes it, and then calls `history.replaceState(null, '', location.pathname)` inside a `try`, which makes the read happen once. The ritual already scrolls the frame into view at every width (task 16), so nothing is added for that.

### Decisions

- **A form, not a link with script.** A real `<form>` gives Enter-to-submit, the browser's label handling and a fallback without script.
- **One parsing file** shared by both pages, rather than a copy of the rules in each.
- **The typed-name path is reused by dispatching `input`** instead of a second function that copies the chip, label and length rules.
- **The query is removed after reading**, so a reload does not raise a second time and does not replace the app saved under that name without being asked.
- **The ritual and the checks are untouched.** The feature only decides when the ritual starts.


## Addendum: pill width, remembered samples, end words (Requirements 27 to 29)

- **Pill (27).** In `oss-shell.ts` the phone rule becomes `.primary { width: 160px; max-width: 160px }`, with `::slotted([slot="primary"]) { width: 100% }`. In `oss-button.ts` the slot sits in `<span class="label">` with `min-width: 0; overflow: hidden; text-overflow: ellipsis`, and `.primary` on a phone takes `padding: 0 var(--s-4)`. The text stays in the button, so the accessible name is the full label. Alternative considered: shorten the label to "Add" on a narrow screen. Rejected because every app sets its own label, so the core cannot know which word to keep, and the name would change with the width.
- **Samples (28).** `first-visit.ts` writes `ossuary:<spec id>:samples` after it adds samples, and exports `readSampleIds` and `forgetSampleIds`. In the template, `start()` sets `samples` to the ids just added, or else the remembered ones, puts the note above the list when there are any, and `reload()` removes the note and forgets the ids once none is in the list. The key sits beside `:visited`, `:alerts` and `:seen`.
- **Words (29).** The template's `renderHome` calls `endLine` and a small headline rule. The functions live in `alerts/end-text.ts` (stage-alerts Requirement 9) so the home line and the notifications share one source.


## Fourth juror fixes (Requirements 31 to 34)

A fourth juror raised apps from the launcher and found three faults: a raised app looks like Pantry Reaper renamed, the ended card does not stand out, and the add pill is cut off.

### 31. A typed name gets its own look (`look.ts` new, `summon.ts`)

```ts
export function deriveLook(name: string): { motif: Motif; palette: PaletteId };
export const DEFAULT_LOOK: { motif: Motif; palette: PaletteId };
```

`deriveLook` trims and lower-cases the name, hashes it with 32-bit FNV-1a (`h ^= code; h = Math.imul(h, 16777619) >>> 0`, offset 2166136261, over UTF-16 code units), then applies a final integer mix (so short names spread) and takes `palette = palettes[mixed % 4]` and `motif = MOTIF_IDS[floor(mixed / 4) % 3]`. Dividing by the palette count before the modulo keeps the two choices apart, so all 12 pairs can occur. The hash is a pure function with no `Math.random`, so a name always gives the same look on every visit. A blank name returns `DEFAULT_LOOK` (the first motif and the first palette, today's default).

`summon.ts` keeps `motifPicked` and `palettePicked`, both false at start. A `change` on a motif or palette radio sets that flag (the visitor's pick wins for the visit, per axis). A new `applyLook(look)` sets `state.motif` and `state.palette` for each axis not picked and sets the matching radio's `checked` in place, so the form shows the result and no focus is lost. The name `input` handler calls `applyLook(deriveLook(state.name))`, before `refresh()`. Because the launcher's name arrives by dispatching the same `input` event (27.4), a name from the launcher is derived the same way. The preset chip handler calls `applyLook(DEFAULT_LOOK)`, so a chip restores today's look for the axes that are not picked and never derives from the preset's name. `refresh()` already writes `state.motif` into the skeleton and `applyTheme(frame, spec.theme)`, so the JSON and the frame show the result with no further change.

*Alternative considered:* derive the look in `buildSpec` from the name when the input has no motif. Rejected: the form needs the derived values to show them in the radios, and `buildSpec` takes the form's explicit choices.

### 32. The ended card (`oss-item.ts`)

The rule becomes:

```css
.card.ghost {
  background: color-mix(in srgb, var(--text-3) 3%, transparent); box-shadow: none;
  border-color: var(--text-3); border-style: dashed;
}
```

The border stays 1.5px, so the card does not change size or move its text. `--text-3` is the brightest muted text token (5.9:1 on the crypt surface, 4.75:1 on the light canvas), so the dashed outline is clearly brighter than `--line-strong` and is itself a 4.5:1 pair. The 3% wash gives the ghost a milky body so it reads as a ghost, not a hole (6% was tried and failed the light-mode contrast test at 4.39:1). The pill is the existing `oss-pill` with the `dead` tone (the word and the tombstone), which every card variant already renders at full strength, and no opacity is applied to it. The motif keeps `opacity: .55; filter: grayscale(1)`. The first-load `to-ghost` keyframe and the `gutter-drain` keyframe animate only `background-color`, `border-color` and `box-shadow` from their slab values, so their end state is the new ghost and they stay as they are. Under reduced motion no keyframe runs and the card is the still ghost card.

*Tests.* In `ghost-card.test.ts` (new): read `OssItem.styles`; the `.card.ghost` rule sets `border-color: var(--text-3)`, a dashed style, a `color-mix` wash from `--text-3`, no hex or `rgb(` literal; the `dead` card renders an `oss-pill` with the `dead` tone; no text rule under `.ghost` sets `opacity`. A contrast test in `contrast-tokens.test.ts` blends `--text-3` at 3% over the canvas and checks `--text`, `--text-2` and `--text-3` at 4.5:1 on it in every theme and mode, and `--text-3` (the outline) at 4.5:1 on the canvas.

### 33. A short add label (`oss-button.ts`)

The button measures its label and swaps to a short one when the full one is cut. Markup:

```
button.b  [svg]  span.label  (slot)            -- the full words, as slotted text
                 span.short  "Add"  (hidden)    -- shown instead when the full label does not fit
```

`short` is an attribute, or else the first word of the slotted text when it has two or more words. A `#fit()` method runs after `render`, on `slotchange`, on a `ResizeObserver` of the button, and when fonts load (`document.fonts?.ready`). It clears `data-short` on the button, reads `measure(label)` (a method that returns `label.scrollWidth > label.clientWidth + 1`, the seam a test overrides), and sets `data-short` and the button's `aria-label` (the full text) when it overflows and a short form exists. The clear and the set happen in one callback, so the browser never paints the full label between them. While `data-short` is set, CSS hides the slot (`.b[data-short] .label slot { display: none }`) and shows `.short`. The host keeps its full text content. Without `data-short` no `aria-label` is set, as before. A one-word label has no short form, so the 160px ellipsis rule stays as the fallback.

The shell's phone bar already fixes the primary pill at 160px, so a label that needs more than the pill's inner width (about 128px) is shortened. A desktop pill grows with its text, so it never overflows and always reads in full.

*Alternatives considered.* (a) Always shorten on narrow screens: it would cut "Add Passport" that fits. (b) An app-supplied short label: every app would need code. The first word is a generic rule for "Add X" labels, and `short` stays available for an app that wants another word. The earlier design ("Pill", requirement 27) rejected shortening because the core cannot know which word to keep. That is still true for an arbitrary label, so the rule is measured, first-word only and overridable, and the full words stay the accessible name, so nothing is lost.

*Tests.* `narrow-pill.test.ts` is updated: a label that fits has no `aria-label` and no `data-short`; with `measure` stubbed to overflow, "Add Fire extinguisher" shows "Add", the button's `aria-label` is the full text and the host text is the full text; when the stub stops overflowing after a resize the full label returns and the `aria-label` is gone; `short="Go"` wins over the first word; a one-word label is never shortened; `disconnectedCallback` disconnects the observer. The styles test checks `.short` is hidden by default and the slot is hidden under `data-short`.

### 34. Gate

The unit tests that assert the old behaviour change in the task that changes it. The e2e edits are listed in the run summary; Playwright is not run by the builder.


## Fifth juror fix: share a raised app (Requirement 35)

A fifth juror wants to send a raised app to someone. The link carries the spec in the address hash. Nothing is uploaded, and nothing happens on the receiving device until its visitor presses "Raise it".

### The module (`apps/launcher/src/summon/share.ts`, new, pure)

```ts
export const MAX_SHARE_BYTES = 8192;
export function encodeSpec(spec: BoneSpec): Promise<string | undefined>;       // 'z.<base64url>' or 'p.<base64url>'
export function decodeSpec(payload: string): Promise<BoneSpec | undefined>;    // never throws
export function readSharePayload(hash: string): string | undefined;            // '#spec=<payload>' only
export function shareLink(base: string, payload: string): string;             // <base>/summon.html#spec=<payload>
export function inputFromSpec(spec: BoneSpec): SummonInput | undefined;
```

- **Format.** `JSON.stringify(spec)` (compact) to UTF-8 bytes, then `CompressionStream('deflate-raw')`, then unpadded base64url, prefixed `z.`. The prefix tells the reader which form it has, because a plain base64url string and a deflate one look alike. Without `CompressionStream` the bytes are encoded as they are and prefixed `p.`. A `p.` payload is always readable. A `z.` payload needs `DecompressionStream`, and without it the answer is nothing.
- **Decode.** Check the length (at most 8192 characters), the prefix and the alphabet (`[A-Za-z0-9_-]`) before anything is decoded. Then base64url to bytes, then decompress through a reader loop that counts bytes and cancels the stream at 8192, then `TextDecoder` with `fatal: true`, `JSON.parse`, and `parseBoneSpec`. Every step is inside one `try`, and any failure is `undefined`. The byte count in the loop is what stops a small payload that inflates to a lot (a decompression bomb).
- **Size.** A built spec is a few KB as compact JSON (four lifespans, names of 64 and labels of 60 characters at most), so 8 KB leaves room. The property test checks that every spec from `buildSpec` fits. `encodeSpec` returns nothing past the limit, so it never makes a link that `decodeSpec` refuses.
- **Hash.** `readSharePayload` accepts `#spec=<payload>` and nothing else (no other keys, so the hash cannot be confused with a future one). `shareLink(base, payload)` resolves `summon.html#spec=...` against `base` with `URL`, so the copied link is absolute and works from any pasted place.
- **`inputFromSpec`.** The reverse of `buildSpec` for what the form can show: name, each lifespan's label, amount and unit from a `duration` base, the motif from `theme.motif`, and the palette by the accent, canvas and display face. It returns nothing when any of that does not fit. This is the safety rule of the feature: the page does not run the shared spec, it only fills the form, and "Raise it" builds the spec again with `buildSpec`. A crafted spec with extra fields, rules or colours therefore shows up as nothing at all, or as the form's own values.

### The copy button (`summon.ts`)

The button sits in `.actions` after "Open in its own tab" as a `ghost` button with a link glyph. `ritual.ts` already shows and hides the own-tab link by its `hidden` attribute, and this feature may not edit it, so `summon.ts` watches that one attribute with a `MutationObserver` and shows the share button when the link is shown. Alternative considered: ask the ritual for a callback. Rejected for this change, because another run owns the ritual file, and the attribute is already its contract with the page.

`raise()` in `summon.ts` remembers the spec it passed to the ritual as `raised`. The click handler calls `encodeSpec(raised)`, builds the link with `shareLink(location.href, payload)` and calls `navigator.clipboard.writeText`. The result goes in a `p.share-line[role="status"]` under the actions: "Link copied. Anyone who opens it can raise this app on their own device." If `writeText` is missing or rejects, the line says the browser blocked the copy, and a read-only `<input class="share-link">` with a visible `<label>` holds the link, selected, so Ctrl+C works. If `encodeSpec` returns nothing the line says the spec is too large to share. `deps.clipboard` is an optional seam (`{ writeText }`) for tests, and defaults to `navigator.clipboard`.

### Opening a link (`summon.ts`)

`startSummon` calls `takeSharedPayload(window)`: it reads `location.hash` with `readSharePayload`, then always removes the hash with `history.replaceState(null, '', pathname + search)` (inside a `try`), so a reload shows the plain form. When a payload is present the launcher's `?name=` intent is not read at all, so the two paths never mix. The payload goes to `renderSummon` as `deps.shared`.

`renderSummon` decodes it (`decodeSpec` is async), maps it with `inputFromSpec`, and if both give a value fills the form in place: the name field, the rows (`renderRows`), and the motif and palette radios. The visitor-pick flags (`motifPicked`, `palettePicked`, `lengthTouched`) are set and `followName` is cleared, so nothing rewrites a shared value while the visitor edits the name. It then writes `p.shared-note[role="status"]` above the form: "Shared with you: <name>. Press Raise it to make it on this device." The name goes in through `textContent`. If an app is already saved under the id (`deps.isSaved`, as for the launcher intent), the note adds the "Open it" link to `summoned.html?app=<id>`.

What the shared path does not call: `raise`, `takeRaise`, `sessionStorage`, `localStorage.setItem`, `openStore` (IndexedDB) and any worker registration. The only read is `loadSpec` for the saved check, which only reads. The test of this rule stubs `indexedDB.open`, spies on `Storage.prototype.setItem` and counts calls of the `raise` seam, then clicks "Raise it" and sees the one call that the click is allowed to make.

### Decisions

- **The hash, not the query.** A hash never goes to a server, not even the one that serves the page, and it is not in the Referer header. The launcher's `?name=` path is a different, same-origin intent and is left alone.
- **Fill the form, do not run the spec.** One path to an app (the form, `buildSpec`, "Raise it") means one place where input is validated. The cost is that a spec the form cannot show cannot be shared. That is every spec the summon page can make.
- **Prefix, not sniffing.** A one-character format tag is exact. Trying to inflate every payload and falling back would turn some plain payloads into errors.
- **Cap while reading.** Checking the payload length alone does not bound the memory a deflate stream can use.
- **Copy what was raised.** The form is editable again after a raise, so the share button uses the remembered spec, which is what the frame shows.

### Gate (35)

Each task below runs `bun run test` and `bun run typecheck`. Another bone-builder run edits `ritual.ts`, `summon.css` and a little of `summon.ts` at the same time, so this feature keeps its `summon.ts` edits small, re-reads the file before each edit, and touches `summon.css` only for the share line and button. A failure only in that run's tests is noted and does not block.


## Fifth juror fixes: the finale, the top of the page, numbers in text (Requirements 36 to 39)

A fifth juror wants the raise to be a finale, found the summon page opening scrolled by about 30 px, and read check rows with their numbers missing. The changes are in `ritual.ts`, a new pure-ish `finale.ts` and `summon.css`. `summon.ts` is not edited, because another run is changing it for the share link.

```
apps/launcher/src/summon/finale.ts        planChips, chipFrom, chipSize, clearOfBox, growKeyframes, FINALE_TIMINGS, startFinale
apps/launcher/src/summon/finale.test.ts   the pure parts, the overlay lifecycle, the css text
apps/launcher/src/summon/ritual.ts        chips in the flight, scroll only when needed, the finale around the checks, numbers in text
apps/launcher/src/summon/summon.css       .key-chip, the grown frame, the checks row over it, .sr-only inside rows
```

### 39. The finale (`finale.ts`, `ritual.ts`, `summon.css`)

*Timeline.* The flight stays 1600 ms and the frame step 400 ms. The finale then starts at the first check and runs beside the checks:

```
0      1600   2000                 2500                  3500            3950 ms
|-- fly --|frame|------ grow ------|------- hold -------|---- settle ----|  then the app loads
              \__ check 1 __ check 2 __ check 3 (450 ms each, 1350 ms) __/
```

`FINALE_TIMINGS = { grow: 500, hold: 1000, settle: 450 }`. The three checks take 1350 ms and the grow and hold 1500 ms, so every check ticks while the frame is full-screen. The sum is 3950 ms, inside 3 to 5 s. The existing `RITUAL_TIMINGS` stay as they are; the old 4 s test is replaced by one on the sum of both.

*Chips.* `planChips(spec): { key, label, slot }[]` returns, in order, `name` (slot 0, the bar), `copy` (1, the headline, only when `spec.copy` is set), `lifespans` (2, first card), `stages` (3, second card, only when a lifespan has `stages`) and `theme` (4, the pill, only when set). `label` is the key in quotes. `chipFrom(origin, index)` is a fixed point inside the JSON panel, so a replay flies the same way. `chipSize(label)` estimates the chip's box from its length (8 px a character plus padding), because layout is not available to a unit test and a chip is `aria-hidden` decoration. Chips are `span.key-chip` in the same `.bones` layer as the bones, so they share its clip (`clipToFrame`) and its `aria-hidden`. They fly in 700 ms with 100 ms between starts, so the last lands at 1100 ms, inside the 1600 ms flight.

*Not over the title.* The title text is `.sk-name`, in the bar slot. `clearOfBox(center, half, avoid, bounds): Point | undefined` returns the center when the item's box does not meet any `avoid` box. Otherwise it tries right of, left of, below and above the meeting box, in that order (4 px gap), and returns the first spot that is inside `bounds` and meets no `avoid` box. It returns `undefined` when none fits, and then the item is not drawn (an item that cannot land cleanly is dropped, never drawn over the title). Both chips and bones go through `keepInside` (which pulls the centre inside the bounds on each axis, when the item fits) and then `clearOfBox`, with `bounds` = the frame's box (so an item may sit a little outside its slot but never outside the frame) and `half` = the item's half size at its largest scale plus its landing lift (a bone is drawn at 1.35 and 6 px higher, a chip at 1.1 and 4 px higher). A spot beside the title keeps the item's place on the other axis, pulled inside the bounds. A bone moved by it keeps its start and its easing. Boxes with no area never meet anything, which is the case in a test with no layout.

*Grow, hold, settle.* `startFinale(parts, deps)` returns `{ settled: Promise<void>; end(): void }`. It:
1. measures the frame (`from`) and the viewport (`to`, from `documentElement.clientWidth/Height`), inserts `div.frame-hold[aria-hidden]` of the frame's size before it (so the panel keeps its height), and sets `data-finale="grown"` on the frame and on `parts.page`;
2. grows: CSS makes the frame `position: fixed; inset: 0` with no radius, and `animateEl(frame, growKeyframes(from, to, radius), { duration: grow, fill: 'backwards' })` runs the move from the old box (top, left, width, height, border-radius, in px; the radius is read from the frame's computed style);
3. holds: `await Promise.race([sleep(hold), skipped])`, where `skipped` resolves on Escape (a `keydown` on the document) or a click on the frame;
4. settles: `growKeyframes(to, from, radius)` with `fill: 'forwards'`, then removes the attributes, the placeholder, the listeners and cancels the animations.
The three parts are timed by the injected `sleep`, not by the animations' `finished` promises, so a missing or stalled Web Animations API cannot hang the ritual and a test sees the same order. The animations run beside the timers, and `finished` is given a catch because `cancel()` rejects it. Without the Web Animations API `animateEl` returns null and the states change at once. `end()` resolves `skipped`, so a failing check, or a thrown error, shortens the hold to nothing and the frame still settles before the ritual returns. `ritual.ts` starts the finale when the first check starts (`parts.frame.dataset.state = 'checking'`), awaits `settled` after the last check (or after a failure) and only then saves and loads the app. New step names: `finale:grow`, `finale:hold`, `finale:settle` (none under reduced motion).

*The checks over the frame.* The checks list does not move in the DOM. While `.summon-grid[data-finale="grown"]`, CSS draws `.checks` as one fixed row near the bottom of the screen (`display: flex; flex-wrap: wrap`), above the overlay (`z-index` above the frame's), on a `--surface` slab with `--shadow-3`. Each `.check` keeps its own `--surface-sunken` slab, glyph and words, so the contrasts are the ones the rows already have, and `aria-live` still announces the ticks. The overlay is above the page's `.raise` bar (`z-index: 3`) and the bones layer (5).

*Why not scale with a transform.* A `transform: scale` of the frame would stretch the skeleton's text and blur its edges, and it changes the frame's hit box. Animating the box with `top`, `left`, `width` and `height` for 500 ms costs a few layouts of one element and keeps the text sharp. The frame holds only the skeleton during the finale (the app's iframe loads after the settle), so there is little to lay out.

*Reduced motion.* `reduced` skips the chips, the bones and the finale, adds no listener and leaves `data-finale` unset.

### 36. The page opens at the top (`ritual.ts`)

The scroll came from `parts.frame.scrollIntoView({ block: 'center' })` that task 16 made unconditional: at 1440x900 the frame is already in view, but centring it moves a page that is a little taller than the window, by about 30 px. `frameVisibility(rect: { top, height }, viewportHeight): number` (exported from `ritual.ts`) returns the part of the frame inside `0..viewportHeight` as `0..1`, and 0 when the height is 0. `runRitual` reads `getBoundingClientRect()` and `window.innerHeight` (or the `documentElement.clientHeight`), and calls `scrollIntoView` only below 0.6. A frame with no layout reads as 0, so a unit test and a page without layout still scroll as before. The phone is unchanged in effect: the frame sits below the form and is mostly out of view. `summon.ts` already starts an auto raise on a timer after load and does nothing else with the scroll position, so the fix is in `ritual.ts` alone.

I could not check this in a browser from here. The e2e case asserts `scrollY` is 0 at the first step of the ritual at 1440x900, so the reviewer sees at once if the 30 px has another cause (scroll restoration, a focus call).

### 37. Numbers in the row text (`ritual.ts`, `summon.css`)

`sentenceOf` writes the prefix, then `span.sr-only` holding the true number as text, then the `oss-ticker` with `aria-hidden="true"`, then the suffix. `textContent` and `innerText` read "The core boundary holds (76 files checked)" with the number once, because the ticker's own shadow text is not part of either, and the host is hidden from the accessibility tree. `.sr-only` is declared in `summon.css` for the page (the core's rule of the same name sits in the shadow stylesheet). The row looks the same: the digits still count, and the real number is clipped to 1 px. The test helper `sentence()` in `ritual.test.ts` replaced each ticker with its value, which would now give the number twice, so it drops the ticker instead.

### 38. Gate

Each task updates the unit tests that assert an old behaviour in the same step: the exact step list (new `finale:*` steps), the 4 s sum (replaced by the sum with the finale), the unconditional scroll and the `sentence()` helper. The e2e edits are listed in the run summary. Playwright is not run by the builder.


## Sixth juror fixes: the real app in the finale, honest numbers, room for the app (Requirements 40 to 43)

A sixth juror saw a grey wireframe in the grown frame and a blank frame of about 0.4 s before the app, read "326 days" in a row that later said "3652 days left", and found no way to give the app room after a raise. The changes are in `ritual.ts`, a new `app-ready.ts`, `summon.ts` (one link) and `summon.css`. Only `apps/launcher/src/summon/*` and `apps/launcher/e2e/summon.spec.ts` change.

```
apps/launcher/src/summon/app-ready.ts        appDrawn(doc), waitForApp(iframe, deps)
apps/launcher/src/summon/app-ready.test.ts   the probe, with fake documents and a fake clock
apps/launcher/src/summon/ritual.ts           checks computed first, save and load before the finale, rows without tickers, the full screen link
apps/launcher/src/summon/summon.ts           `fullScreen` link in `SummonParts` and in the actions
apps/launcher/src/summon/summon.css          iframe hidden, inert and then shown; the sr-only number rule goes
```

### 40. The real app in the finale (`ritual.ts`, `app-ready.ts`, `summon.css`)

*Why it showed a wireframe.* `runRitual` grew the frame during the checks and saved and loaded the app after the settle. The frame held only the skeleton while it was full screen, and the iframe was attached afterwards, on top of the skeleton and blank until its first paint.

*New order.*

```
0      1600   2000 ........ app ready ........ +500 grow  +1000 hold  +450 settle
|-- fly --|frame step (400 ms wait) | save + load iframe, wait for the samples |--- finale: the app, grown ---|  running
          \_ the three results are computed here, before anything is written _/   \_ the rows tick during grow and hold _/
```

1. After `framed`, `runRitual` computes the three results (`checkSpecValid`, `checkBoundary`, `checkEngine`) with the same functions as before. They are pure and fast, and the rows still tick one by one later, so each row still ticks only after its check has passed.
2. IF one failed: the old failure path stays. The finale starts with the skeleton, the rows tick up to the failing one, the finale ends and settles, nothing is saved or loaded.
3. IF all passed: `Promise.all([sleep(frame), prepare()])`, where `prepare` saves the spec (step `saved`), sets `frame.dataset.app = 'loading'`, and calls `loadFrame` (attach the iframe, `inert`, wait for `load`, then `waitForApp`). The load overlaps the 400 ms step. Then `frame.dataset.app = 'ready'` and `startFinale` runs with the checks ticking beside it, as before. After `finale.settled` the frame is set to `running`, the iframe loses `inert`, the links show and focus moves to the heading. `loadFrame` is not called again, so nothing reloads.
4. IF `loadFrame` throws: the rows are settled at once to their results, the error note is shown, no finale, `{ ok: false, failed: 'frame' }`.

*The probe (`app-ready.ts`).* `appDrawn(doc: Document): boolean` walks the document and every open shadow root, collects the `oss-item` elements and returns true when there is at least one and each has an `oss-decay` (in its shadow root) whose own shadow root holds an `svg`. A motif with no items yet, or an item whose motif has not drawn, is not ready. `waitForApp(iframe, { sleep, now, interval = 50, ceiling = 4000 })` loops: read `iframe.contentDocument` inside a `try` (a throw means it cannot be read, so resolve true), return when `appDrawn`, else `sleep(interval)` until `ceiling` ms have passed, then resolve false. The clock and sleep are parameters, so the test runs it with fake ones. The default `loadFrame` is `attach, await load (8000 ms guard as today), await waitForApp`.

*The iframe states (`summon.css`).*

```
.frame iframe                                   opacity: 0; pointer-events: none        (loading: the skeleton shows through)
.frame[data-app="ready"] iframe                 opacity: 1                              (the app, and the grown frame shows it)
.frame[data-state="running"] iframe             pointer-events: auto
```

`inert` is set on the iframe by the ritual when it attaches it and removed at `running`, so the keyboard and a screen reader never reach the app early, and a click on the grown frame lands on the frame (39.7). Under reduced motion `data-app` is set to `ready` at once and `running` follows in the same run. `reset()` clears `data-app`, `inert` and the iframe, as before. The skeleton is removed by the existing `data-state="running"` rule, after the settle, so there is always the skeleton or the app in the frame.

*Why the iframe is not scaled with a transform for the grow.* The frame grows by its box (39.4), and the app inside reflows at the new width: the panel is narrow (phone layout) and the screen wide (desktop layout). That is the same app at two widths, and a visitor sees the real layout change, which is the point. The cost is a reflow per frame for 500 ms in one iframe with three cards.

*Alternatives considered.* (a) Keep loading after the settle but fade the skeleton in the grown frame: still a wireframe. (b) Load the iframe at `flying`: the three checks may still fail and the app would already be saved, so no. (c) Make the checks async and tick them while the iframe loads: more states for no gain, the checks cost milliseconds. Computing first keeps "save only after the checks passed".

### 41. Check rows (`ritual.ts`, `summon.css`)

`row()` writes "Checking..." in the sub line (it was "Waiting"). `sentenceOf(result)` returns `[result.text]`: the sentence with its number as plain text. The `oss-ticker`, the `.sr-only` span, the `TICK` duration of the ticker and the `.sr-only` rule in `summon.css` go. A row therefore changes in one step from "Checking..." to its whole sentence. `oss-ticker` stays in core for other users; the ritual no longer imports `oss-ticker` through the effects barrel for rows.

*Test.* `ritual.test.ts` records `textContent` of every row at every `onStep` and once more at the end, and checks that no row text contains a digit before its own `check:*` step, and that after it the number equals `checkEngine(...).count` or the number of core files. The old "numbers in text" tests are rewritten for plain text (no ticker, no `.sr-only`).

### 42. Full screen link (`summon.ts`, `ritual.ts`, `summon.css`)

`SummonParts` gains `fullScreen: HTMLAnchorElement`, a `link full-screen` anchor with the text "Open full screen", `hidden`, and no `target`. `renderSummon` puts it first in `.actions` and `ritual.ts` hides it in `reset()` and shows it with `ownTab` at `running`, with `href = summoned.html?app=<id>`. `summon.css` gives it the same rule as `.own-tab[hidden]`. It is a quiet link, so the page keeps one primary pill. It opens in the same tab so the app fills the window; the browser's Back button returns to the summon page. The form and JSON panels are unchanged. Alternative considered: make the frame the dominant column after a raise. Rejected for now: it moves the form and the JSON, and the juror's wish ("give the app room") is met by one click.

### 43. Gate

Each task updates the tests that assert the old behaviour in the same step. `apps/launcher/e2e/summon.spec.ts` is edited for: the step order and the loading after the settle, the check rows' ticker, "Waiting", and a new case for the real app in the grown frame and the full screen link. The summary lists each. Playwright is not run by the builder.


## Places and natural copy (Requirements 44 to 47)

A raised app should differ by more than motif and palette, and its words should not read as filled-in templates. The change is a spec change: the builder writes one more field and three fixed strings, and the generic template app already renders both (`fieldText` and `shortLine` in core read `entity.summaryFields` and enum labels; the add sheet draws an enum as a segmented control up to 4 options and a select above). Nothing is added to the template, core or any app.

```ts
export const PLACE_KEY = 'place';
export const MAX_PLACES = 6;
interface SummonInput { /* ... */ places?: string[] }          // optional; absent or [] builds the old spec
export function parsePlaces(text: string): string[];            // split ",", trim, drop blanks and slug duplicates; never cuts
export function placesOf(spec: BoneSpec): string[];             // option labels of an enum field "place", else []
```

- **Field:** with 1 to 6 places `buildSpec` appends `{ key: 'place', kind: 'enum', label: 'Where', options }` after the date fields and sets `entity.summaryFields: ['place']`. The field is not `required`: the add sheet's segmented control starts with nothing chosen, so a required place would stop "Save item" until one is picked. Option `value` is the folded slug (`fold(label, '-')`, or `place-<n>` when empty), `label` the place as typed. `parsePlaces` removes slug duplicates, so the schema's unique-option rule cannot trip. Without places the spec is byte-for-byte what it was.
- **Input errors:** `places` that is not an array of strings, longer than 6, or has a blank entry or one over 40 characters is an input issue with path `places`, reported with the others before anything is built. The form maps the `places` path to the field's error line.
- **Form:** the field sits below the lifespans and above the motif, labelled "Where is it kept", with a hint ("Optional. Up to 6, separated by commas.") joined by `aria-describedby`, plus the error when there is one. State keeps the raw text; `inputOf` runs `parsePlaces` on it. A preset chip sets the text from `Preset.places` (a `string[]` joined with ", ") and clears `placesTouched`. A keystroke in the name field empties the text in place unless `placesTouched` (it follows `lengthTouched`, 20.1). A shared link fills the text from `placesOf(decoded)` and sets `placesTouched`, because `inputFromSpec` in `share.ts` knows nothing of places and `share.ts` is outside this spec's paths.
- **Copy:** `copy: { emptyTitle: 'Nothing here yet', emptyBody: 'Add your first one to watch it count down.', addLabel: 'Add one' }`. These are the spec's own `copy` fields, which the template reads (`copy.addLabel` for the pill, `copy.emptyTitle` and `copy.emptyBody` for the empty state). Because the strings no longer hold the name they need no escaping or length cut. The frame skeleton's pill reads `spec.copy.addLabel`.
- **Samples:** `buildSamples` sets `item[PLACE_KEY]` to `options[i % options.length].value` for sample `i` when the spec has an enum `place` field. `fillItem` still fills the first option for the checks.
- **Presets:** Passport "Drawer, Safe, Travel bag", Gym pass "Wallet, Gym bag", Sourdough starter "Fridge, Counter", Car inspection none.
- **Not done:** the template has no filter chips (none found in `app.ts` or in core's list), so the place shows on the card's short line and in the add sheet. A filter row would be a template or core change, outside this spec's paths.
- **Tests:** `build-spec.test.ts` (field, `summaryFields`, absent equals old spec, limits and issues, slug duplicates, `parsePlaces`, `placesOf`, copy strings), `samples.test.ts` (places by index, wrap, none without a field), `summon.test.ts` (field, errors, presets, typed name clears, JSON, shared link fills it). Existing assertions of the old copy move with the code. E2E: the add pill name in `apps/launcher/e2e/summon.spec.ts`.
