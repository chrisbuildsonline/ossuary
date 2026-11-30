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
- **Entity:** `name` (text, required) is the `titleField`. Each lifespan gets a date field `start_<n>`, required, labelled "Started on" or "<label> started on".
- **Lifespan:** `{ id: slug(label) (with -2, -3 on a clash), label, startField, base: { type: 'duration', amount, unit }, stages }`.
- **Stages:** `days = amount * {1, 7, 30, 365}[unit]`. Candidates are `fresh` (first), `soon` at `max(1, ceil(0.25 * days))`, `urgent` at `max(1, ceil(0.07 * days))` and `dead` (last). A middle stage is kept only when its threshold is strictly below the previous kept one. Labels are plain words ("Fresh", "Ending soon", "Last days", "Ended"). A 1-day lifespan keeps `soon` at 1 and drops `urgent`.
- **Theme and copy:** the palette picks `accent`, `accentInk`, `accentTint`, `canvas` and `display` from the existing themes (`ember` is Pantry Reaper's, `spectral` Warranty Wraith's, `slate` the launcher's, `verdigris` the Library Lich theme). The motif comes from the input. The empty state and add label are built from the name ("Add your first <name>", "Add <name>"), with no domain words.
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
