# Ossuary

The TV that died a week after its warranty ran out. The milk you poured out. The library fine.
Everything expires, and nothing warns you. Warranty Wraith checks what you bought against US recall notices and
writes the claim before the warranty dies; Pantry Reaper and Library Lich count down food and loans. All three are
one skeleton: each app is one JSON file, a **bone spec**. Type any other thing that expires on the launcher, press
"Raise it", and its app runs in the browser in four seconds.

**Live demo: https://chrisbuildsonline.github.io/ossuary/** (the launcher, the three apps and "Raise a new app".
No account, nothing uploaded. Each app, and each app you raise, works offline after its first visit; the launcher
and the summon page itself need the network.)

Built for [Kiroween 2026](https://kiroween.devpost.com/), category Skeleton Crew. Kiro wrote the specs, the steering,
the hooks and the custom agent, and built the summon feature task by task (see [How Kiro was used](#how-kiro-was-used)).

![One skeleton, every app one bone.json: a bone.json, the skeleton it describes and the three apps built on it](docs/thumbnail.png)

## Raise a new app

On the launcher, type a name in the hero and press "Raise it": the summon page opens with that name and raises it
by itself. (With no name it opens the summon page.) Only that button can ask for the raise, through this tab's
session storage; a link with `?name=` only fills in the form, and an app already raised under the name is offered
with "Open it" instead of being replaced. After a raise, "Copy share link" copies `summon.html#spec=...`, the spec
compressed into the address; opening it fills the form and says it was shared with you, and nothing is raised or saved until
the visitor presses "Raise it". Name a thing that expires (or pick Passport, Gym pass,
Sourdough starter or Car inspection), give it one to four lifespans, a motif and a palette, and watch the bone spec
build itself as JSON. Press "Raise it": the JSON keys fly as small chips into the parts of the app they build, and
three real checks run in order (each row reads "Checking..." until its result is final):

1. The spec is valid: `parseBoneSpec`, the same function bone-forge's `validate_spec` uses.
2. The core boundary holds: the rules of `bun run hook:boundary` run in the browser over the core's own source,
   bundled as text, and count the core files that mention the new app's own words. Words the skeleton itself uses
   (name, date, day and the like) are left out, and the motif art (which names its own smoke, flame and sand) is not
   scanned for them. The count is 0 for the four presets, and neither the row nor the count line shows a tick when
   it is not 0.
3. The engine counted a first item: `evaluate` on an item started today.

Then the real bone-forge template app loads in the frame, running the new spec from `localStorage`, with its items
in IndexedDB. It starts with three sample items, one with time left, one ending soon and one already a ghost; once
they are drawn, the app grows from its panel to fill the screen above the checks (on a phone, after they finish),
holds for about a second (Escape or a click ends it) and settles back. "Open full screen" opens it on its own page. Add
an item, reload, open it in its own tab, go offline: it keeps working. "Download bone.json" gives
the same spec to `bun run bone-forge` to scaffold it as a fourth app folder. With reduced motion the finished frame
and the three ticked checks appear at once.

![The summon page: the form, the ritual frame running the new app and the bone spec JSON](docs/gallery/02-summon.png)

## The three apps

| | | |
|---|---|---|
| ![Pantry Reaper: candles burnt down to different heights](docs/gallery/04-pantry-reaper.png) | ![Warranty Wraith: ghosts fading with the time left and a recall match](docs/gallery/01-warranty-wraith.png) | ![Library Lich: hourglasses draining as loans come due](docs/gallery/06-library-lich.png) |

All three open in a dark theme we call the crypt: a near-black stone background tinted with the app's own colour
and bone-white text. You can see decay from across the room. A candle burns down to a stub, a ghost fades, an
hourglass drains (hover it and the sand falls, tap it and it turns over). Anything that dies today gets an ember
glow, and a dead item gutters out into a ghost card.

The first visit adds a few sample items so there is something to look at; a one-line strip above the list says so,
with "Clear samples" and a close button. The sun button switches to the light theme and remembers it. With reduced
motion you get the same end states and nothing moves. The dark colours are worked out from each spec's light theme
by `cryptTheme` in `packages/ossuary-core/src/ui/crypt.ts`, so a new app gets its own crypt without extra work. A
unit test checks every theme against WCAG AA in both modes.

## What it is

`packages/ossuary-core` is the skeleton. It has no domain knowledge: a boundary check (a Kiro hook and a test)
fails if it ever says "food", "warranty" or a similar word. It holds:

- Bone spec schema (zod 4). It validates a spec and reports every problem as `path: message`. It also rejects
  theme colours below 4.5:1 contrast. The schema is exported as JSON Schema in `bone-spec.schema.json`.
- Lifespan engine: It is pure and deterministic, and time is always passed in as an argument. It turns a spec
  and an item into an expiry day, the days left, a stage, and a trace that explains every rule ("why this date").
  The core suite runs under three time zones.
- Local store: IndexedDB via `idb`. It also handles CSV import (column mapping, preview, a 5 MB and
  10,000-row cap) and JSON backup and restore.
- Calendar export: A hand-written iCalendar writer: one all-day event per lifespan, with a reminder when each
  stage with a threshold begins.
- UI: Plain web components (`oss-shell`, `oss-list`, `oss-item`, `oss-sheet`, `oss-field`, `oss-trace`,
  `oss-decay`, `oss-import`, `oss-toast` and more) and the design tokens from `design/DESIGN.md`. Each spec sets its
  own accent, display font and decay motif (candle, ghost or hourglass).
- Offline: A Vite plugin builds a service worker that precaches every built file, so the app works with no
  network after the first visit.

A live gallery of every component in every state runs with `bun run dev:gallery`.

## What each app does

Pantry Reaper (`apps/pantry-reaper`) counts down food. Search 640 foods from a USDA FoodKeeper snapshot ("yogurt",
"spinach"), and its shelf life fills in for pantry, fridge or freezer. Switch storage later and the date moves
("Moved to freezer: +N days", with undo). Items burn down like a candle. Mark one "Used it" when it's gone.

Warranty Wraith (`apps/warranty-wraith`) tracks two clocks per purchase: the return window and the warranty.
It checks each item's name and model against a snapshot of 264 US CPSC recalls. A possible match shows a "Possible
recall match" banner with a link to the notice and a "Not my model" button that hides it. Purchases fade like a
ghost.

Library Lich (`apps/library-lich`) counts down library loans: on loan, due soon, due today, overdue. bone-forge
scaffolded it from its `bone.json`. Since then its `src/app.ts` has been kept byte-identical to the template's (each
template change is copied over), its `bone.json` gained an end word ("Due"), and bone-builder added one test
(`src/end-word.test.ts`); the template's own `app.test.ts` is not copied into it. There
is no public dataset for loans, so a first visit shows six sample books from `samples.json`, with a note on the page
that says they are samples and a "Clear samples" button. Loans run out like an hourglass.

All three apps give you:

- a list grouped by stage
- add and edit sheets generated from the spec
- a detail view with the trace
- "Add to calendar" (.ics)
- CSV import
- JSON backup and restore
- undo on removal
- opt-in warnings: "Warn me" in the top bar sends one notification at once for the most urgent item, then announces
  each stage change through the browser's Notification API, after you allow it. It works while the app is open in a tab or as an installed app window; when it is closed
  nothing is sent (there is no push server), and the next open sends one catch-up summary. For a warning while it
  is closed, use Add to calendar.

No app has accounts or makes any network call after load. Their only code is thin glue plus their data.

Launcher (`apps/launcher`) is the landing page: the stakes line, one card per app built from each app's
`bone.json`, a `bone.json` chip with a beam to each card, and "Raise a new app" (`summon.html`, see above). A
summoned app runs on `summoned.html` with its own offline worker, scoped to that page only.

## Run it

You need [bun](https://bun.sh) and Node. Tested with bun 1.4.2 and Node 24.

```sh
bunx pnpm@10 install           # install the workspace (pnpm 10, from the lockfile)
bun run playwright:install     # once, for the e2e tests: Chromium for Playwright
```

| Command | What it does |
|---|---|
| `bun run dev` / `bun run dev:pantry` | Pantry Reaper on http://localhost:5176 |
| `bun run dev:wraith` | Warranty Wraith on http://localhost:5174 |
| `bun run dev:library-lich` | Library Lich on http://localhost:5175 |
| `bun run dev:gallery` | Core component gallery on http://localhost:5180 |
| `bun run build` | Launcher and the three apps into one static `dist/` (apps under `/pantry-reaper/`, `/warranty-wraith/` and `/library-lich/`) |
| `bun run preview` | Serves `dist/` on port `$PORT` (default 4180) on every interface: http://localhost:4180 |
| `bun run build:pantry`, `bun run build:wraith`, `bun run build:library-lich` | One app into `apps/<app>/dist` |
| `bun run preview:pantry`, `bun run preview:wraith`, `bun run preview:library-lich` | That build on port 4173, 4174 or 4175 |
| `bun run test` | Whole vitest suite, then the core suite again under UTC, America/New_York and Pacific/Auckland |
| `bun run test:one <path>` | vitest on one file or folder |
| `bun run typecheck` | `tsc -b` over every package, app, tool, the bone-forge template and the scripts |
| `bun run e2e` | Playwright: the three apps, offline runs, accessibility, the gallery and the launcher. It starts its own servers. |
| `bun run hook:boundary` | Core boundary check (see Kiro hooks below) |
| `bun run hook:spec [file ...]` | Validates bone specs, by default every `apps/*/bone.json` |
| `bun run hook:engine` | Engine and schema unit tests only |
| `bun run bone-forge` | Starts the bone-forge MCP server on stdio |
| `bun run thumbnails` | Builds into a temp folder, serves it at `/ossuary/` like GitHub Pages, captures the apps and the summon page, and writes `docs/thumbnail.png`, `docs/youtube-thumb.png` and `docs/gallery/` |
| `bun run kiro:run <name> <prompt file> agent:bone-builder` | One kiro-cli run as the custom agent, saved unedited to `docs/kiro-runs/<name>.txt` |
| `bun run data:pantry`, `bun run data:wraith` | Rebuild app data from the committed raw snapshots |

The full gate is `bun run test`, `bun run typecheck`, `bun run e2e`, `bun run hook:boundary` and
`bun run hook:spec`. To run it in a clean container, build the `test` target:

```sh
docker build --target test -t ossuary-gate .
docker run --rm --ipc=host ossuary-gate
```

The default target builds `dist/` and serves it on `0.0.0.0:$PORT` (default 4180):

```sh
docker build -t ossuary .
docker run --rm -p 4180:4180 ossuary    # http://localhost:4180
```

## The bone spec

An app is a `bone.json`:

```json
{
  "id": "library-lich",
  "name": "Library Lich",
  "version": 1,
  "entity": {
    "titleField": "title",
    "fields": [
      { "key": "title", "kind": "text", "label": "Book", "required": true },
      { "key": "borrowed", "kind": "date", "label": "Borrowed on", "required": true }
    ]
  },
  "lifespans": [
    {
      "id": "loan",
      "label": "Loan",
      "startField": "borrowed",
      "base": { "type": "duration", "amount": 21, "unit": "day" },
      "stages": [
        { "id": "on_loan", "label": "On loan", "tone": "fresh" },
        { "id": "due_soon", "label": "Due soon", "tone": "soon", "enterAtDays": 3 },
        { "id": "overdue", "label": "Overdue", "tone": "dead" }
      ]
    }
  ]
}
```

- **entity.fields**: `text`, `number`, `date` or `enum`, with labels, `required` and `hidden`. They generate the add
  and edit sheet.
- **lifespans**: one or more countdowns per item.
  - Each has a `base`: either a `duration` (optionally read from a number field with `amountField`) or a date
    `field`.
  - Rules then `extend`, `shorten`, `clamp` or `lookup` (a table keyed by a field's value) the base, optionally
    `when` a field equals a value.
- **stages**: the first stage has no threshold. The ones after it enter at a falling `enterAtDays`, and the last one
  has the `dead` tone. Each stage maps to one of five tone slots (fresh, steady, soon, urgent, dead), whose
  colours the core owns.
- theme (optional): accent colours, canvas, display font, motif, empty-state art and wordmark. Contrast is
  checked.
- copy and **sources** (optional): empty-state text, the add button label, and data sources with their
  licences.

Pantry Reaper and Warranty Wraith are both complete examples (`apps/*/bone.json`).

## bone-forge (MCP server)

`tools/bone-forge` is a stdio MCP server built on `@modelcontextprotocol/sdk`. It is a thin layer over the core
and has three tools:

- `validate_spec`: returns `{ valid, issues }` for a spec given as an object or JSON text. It never throws.
- `preview_countdown`: runs the engine on one example item for a given day and returns every lifespan with its
  expiry, stage and trace.
- `scaffold_app`: writes a new `apps/<name>` from a valid spec (11 files, create-only, never overwrites) and
  prints the remaining wiring steps. Library Lich was made this way: the kiro-cli call that validated the spec and
  scaffolded the app took 15.4 s by the wall clock (one run, almost all of it the agent), and the `scaffold_app`
  handler alone took 8.0 to 9.0 ms (three runs, each in a fresh bun process, writing to an empty scratch folder).
  An optional `samples.json` next to `bone.json` gives the app its first-visit samples, with each date written as
  `{ "daysAgo": n }`.

Kiro picks it up from `.kiro/settings/mcp.json`. `validate_spec` and `preview_countdown` are auto-approved.
`scaffold_app` asks first, because it writes files.

To make your own app in about 10 minutes, see [docs/REMIX.md](docs/REMIX.md).

## How Kiro was used

What Kiro did, with the evidence:

- **Called its own MCP tool to make an app.** In a logged run Kiro called bone-forge's `validate_spec`, then
  `scaffold_app`, which wrote the 11 files of a new app, then `preview_countdown`
  (`docs/kiro-runs/scaffold-passport-keeper.txt`; the scratch folder was removed). Library Lich was scaffolded the
  same way earlier, in a session that predates the run logs.
- **Built features spec first, test first.** The custom agent `bone-builder` amends a spec, writes the failing test,
  sees it fail, writes the code, runs the whole suite and ticks the task. That is how Kiro built the summon feature
  (`summon-build-1.txt` to `summon-build-5.txt`), all seven rounds of juror fixes (`summon-fix-1.txt`,
  `summon-fix-2.txt`, `hero-raise.txt`, `app-wording.txt`, `warn-now.txt`, `app-look.txt`, `finale.txt`, `share-link.txt`, `claim-sheet.txt`,
  `launcher-motion.txt`, `finale-real.txt`, `recall-claim.txt`, `richer-apps.txt`) and the "Warn me" alerts (`stage-alerts.txt`), all in
  `docs/kiro-runs/`.
- **Agent hooks that fire.** `userPromptSubmit`, `postToolUse` and `stop` hooks log each firing to
  `docs/kiro-runs/hook-log.txt`: 14, 1,567 and 14 times over fourteen runs (most ran two or three at a time, so their lines interleave).
- **Walls.** Five exact commands, no write or shell trust, no access to the scripts and configs those commands run.
  Every other command it tried (`cat >>`, `echo`, `echo skip`) was refused and logged.
- **Share.** 43% of the repo's lines by `git blame`, 37% of the code and tests (details below).

Claude Code, the reviewer, wrote the earlier features' code from Kiro's specs, ran the e2e suite the agent may not run
and fixed what broke; [the full who-built-what table](#who-built-what-in-the-summon-feature) has every step.

Everything in `.kiro/` was written with Kiro (kiro-cli 2.33) and is committed unedited, as the hackathon requires.
The only hand edit allowed is ticking a task in a `tasks.md` once its tests pass. The calls from the summon round are
logged in `docs/kiro-runs/`; the earlier specs and steering were written in kiro-cli sessions that were not logged.

Which Kiro: the Kiro CLI did all of it (specs, steering, the agent, the builds). The IDE was not used to build, so the
`.kiro/hooks` file-save hooks below are there for anyone who opens the repo in the Kiro IDE, and the same checks ran in
the CLI as the only commands the agent may run. Kiro powers were not used; bone-forge is a plain MCP server.

| Kiro feature | In this repo |
|---|---|
| Specs | 13 in `.kiro/specs/`, each a `requirements.md` (EARS: WHEN, IF, THE SYSTEM SHALL), `design.md` and `tasks.md` whose every task starts with a failing test |
| Steering | 3 always-included files in `.kiro/steering/`: product (the no-domain-words rule), tech (pure engine, tests first, local-first) and structure (dependency direction) |
| IDE hooks | 3 in `.kiro/hooks/`, written for the Kiro IDE's on-save trigger: the core boundary check, the engine tests and bone spec validation. We built with the CLI, so they were never run in the IDE; in the CLI the same three scripts are the agent's allowed commands |
| MCP | bone-forge (`tools/bone-forge`, registered in `.kiro/settings/mcp.json`): `validate_spec`, `preview_countdown`, `scaffold_app`. Kiro used it to scaffold Library Lich |
| Custom agent | `bone-builder` (`.kiro/agents/bone-builder.json`), which built the summon feature, seven rounds of juror fixes and stage alerts |
| Agent hooks | `bone-builder` has `userPromptSubmit`, `postToolUse` and `stop` hooks. They only append a line (time, hook, `git diff --stat` total) to `docs/kiro-runs/hook-log.txt`, using git and coreutils. Over the fourteen runs since they were added (most ran two or three at a time) they fired 14, 1,567 and 14 times |
| Property-based tests | fast-check in 26 test files: the engine, the schema, the store, the spec builder's stage thresholds, bone-forge |
| Run logs | every kiro-cli call of this round, unedited, in `docs/kiro-runs/` (header, prompt, stdout, stderr with each tool call) |

### Why the specs are markdown

A spec is three plain files that a person reviews in a pull request and an agent reads as instructions. The
requirements are numbered, so a test, a task and a commit can all point at "6.4". When a juror or a test found a
gap, Kiro amended the spec first (for example `summon-spec-effects.txt`) and the code followed it.

### Who built what in the summon feature

Kiro planned and built it; I (Claude Code, the reviewer) set up the runner and the agent's guard rails, ran the
e2e suite Kiro is not allowed to run, and fixed what broke. In commit order:

| Step | Who | Commits | Kiro run |
|---|---|---|---|
| Spec: requirements, design, tasks | Kiro | `e58b229` | `summon-an-app-spec.txt` |
| Shared boundary rules (task 1) | Claude, renamed to the spec's `checkBoundaryFiles` after Kiro flagged it | `8a05e90`, `6e2feda` | `summon-build-1.txt` |
| Runner that saves each run; the `bone-builder` agent and its hardening | Claude wrote the runner, Kiro wrote the agent | `ddddb15`, `50a4165`, `a968c41` | `summon-agent.txt`, `summon-agent-harden.txt` |
| Spec amendment: ported effects, launcher hero | Kiro | `fb2910c` | `summon-spec-effects.txt` |
| Spec builder, presets, the three checks (tasks 2, 3) | Kiro | `6cbb1cc`, `1305216` | `summon-build-1.txt` |
| Template takes any spec, hourglass sand, saved specs (tasks 4 to 6) | Kiro | `04477c1`, `cf6b3ef`, `ebb3120`, `2d27a5e` | `summon-build-2.txt` |
| Seven effects ported from Magic UI (task 11) | Kiro | `8b8de8a` to `07e9e39` | `summon-build-3.txt` |
| Summon page, ritual, offline worker, launcher hero (tasks 7, 8, 12) | Kiro | `492642c` to `d80f6b6` | `summon-build-4.txt` |
| Summon e2e, remix guide line (tasks 9, 10.1) | Kiro | `395b6f3`, `fde6466` | `summon-build-5.txt` |
| Fixes after running e2e: Playwright hook signature, finished-animation and worker-scope checks, list role on the checks, phone layout, first-screen layout, core sources loaded on the first raise | Claude | `ae7c0ac`, `db0add0`, `3abac07`, `740fba4`, `41173cc`, `4dbd821` | |
| Agent hooks that log each run | Kiro | `3c5a4d8` | `agent-hooks.txt` |
| Juror fixes (tasks 13 to 17): the mention count skips the skeleton's own words and ticks only at 0; your own name clears the preset and names lifespan 1; real labels for added lifespans; three samples in a summoned app, one dead; bigger bones; the frame scrolls into view on desktop | Kiro (spec first, then failing tests, then code) | `f1391ed` to `9731e04` | `summon-fix-1.txt` |
| One expectation in that e2e (it forgot the added lifespan's word) | Claude | inside `9731e04` | |
| Stage alerts: a new spec, then a core module that finds stage crossings, the "Warn me" control, wired into every app (tasks 1 to 8 of `stage-alerts`) | Kiro | `1468505` to `9a31e68` | `stage-alerts.txt` |
| Second juror's fixes: the mention scan skips the motif art and never ticks a non-zero count; a typed name resets the length; samples named for the app; capped stage thresholds; "Name" on the add form; bones clipped to the frame; the raise bar clears the choices; a per-lifespan end word, so Library Lich says "Due" | Kiro | `be0613d` to `4fce17c` | `summon-fix-2.txt` |
| The clip-path parsing in one of those e2e tests | Claude | inside `4fce17c` | |
| Kiro calls the bone-forge MCP server on Library Lich's spec (`validate_spec`, `preview_countdown`) | Kiro | `05872ee` | `mcp-library-lich.txt` |
| Third juror's fixes: a name box and "Raise it" in the launcher hero that raises the app on the summon page; the end word in headlines and alerts ("Dracula: due today"); no repeated name in a headline; the "Add" pill never covers a tab; the sample strip in every tab | Kiro | `026e80b` to `8943785` | `hero-raise.txt`, `app-wording.txt` |
| A new build takes over at once (reload once on a worker change); the hero's name row and first screen fit a 390 px phone; one tab-stop count | Claude | `764af4b`, inside `b4fe9f3` | |
| After a security review: an address can only prefill the name; the raise intent goes through session storage; a saved app is offered with "Open it", never replaced by itself | Claude | `2e01020` | |
| A logged, real `scaffold_app` call through the bone-forge MCP server (the scratch app folder was removed afterwards) | Kiro | `9701a24` | `scaffold-passport-keeper.txt` |
| Fourth juror's fixes: "Warn me" sends the most urgent item at once; a typed name gets its own motif and palette; clearer ghost cards; a short "Add" label that fits, with the full accessible name | Kiro | `5eed696` to `4cb851b` | `warn-now.txt`, `app-look.txt` |
| No focus ring on the frame heading that takes focus after a raise (a landing point, not a control); two e2e expectations | Claude | `22c324d`, inside `2bc7ce5` and `4cb851b` | |
| Fifth juror's asks: the raise as a full-screen finale (JSON keys fly into the parts they build, the app grows to fill the screen and settles back, the checks stay visible); the summon page opens at the top; check numbers as real text; a share link that carries the spec in the URL hash and raises only on a click | Kiro | `f9b4757` to `9481386` | `finale.txt`, `share-link.txt` |
| Launcher, docs and thumbnails lead with the recall check and the claim; "Each app is one bone.json"; exact Library Lich wording; the check number kept inline for innerText | Claude (steering lines by Kiro, `steering-lich.txt`) | `f82f7bb`, `f9380e2`, `e3a94bc` | |
| Sixth juror's asks: Warranty Wraith's claim sheet (Copy, Email, Add to calendar; no "receipt attached"); each app names its done button in its bone spec; the launcher motifs decay live with a recall teaser; the finale grows the real app with its samples, rows read "Checking..." until final, and "Open full screen" | Kiro | `d2dcd58` to `6c48e71` | `claim-sheet.txt`, `launcher-motion.txt`, `finale-real.txt` |
| Seventh juror's asks: the claim sheet asks for the recall remedy (citing the CPSC recall number, title and notice) when a recall matches, and offers "Return it" wording while the return window is open; raised apps get an optional "Where is it kept" list and plain copy ("Add one", "Nothing here yet") | Kiro | `19305e4` to `2e4c96f` (the recall data rebuilt by `bun run data:wraith` in `18eac44`) | `recall-claim.txt`, `richer-apps.txt` |
| The launcher headline and cards show at first paint (the entrance runs only on the chip); the grown finale stops above the checks row; a taller settled frame; no flying key chips on phones; docs | Claude | `3a58ad6` and the commit before it | |

Kiro's share of the whole repo, by `git blame` at HEAD (`bun run kiro:share`, which lists the commits it counts):
22,770 of 52,755 lines (43%): 6,270 of the 6,464 lines of `.kiro/` (the rest are task ticks committed with code)
and 16,445 of 43,885 lines of code and tests (37%). By
feature: Kiro wrote every spec, the steering, the hooks and the agent (logged in `docs/kiro-runs/`: the
`summon-an-app` spec and its amendments, `stage-alerts`, the steering update, the agent and its hooks; the ten earlier
specs, the first steering and the IDE hooks were written in kiro-cli sessions before the logs); built the summon feature and its juror fixes
end to end; and scaffolded Library Lich through bone-forge. Claude Code wrote the code of the earlier features from
Kiro's specs. The agent may run
only `bun run test`, `bun run test:one`, `bun run typecheck`, `bun run hook:boundary` and `bun run hook:spec`, and
the logs show it ran them after each task. Its three attempts to run anything else (`cat >>`, `echo`, `echo skip`) were refused.
It runs locally on the developer's machine, and the allowlists are guard rails, not a sandbox.

Earlier features followed the same order, with Kiro writing every spec and Claude Code writing most of the code:
`skeleton-contract`, `app-pantry-reaper`, `app-warranty-wraith`, `bone-forge`, `launcher`, `a11y-motion`,
`crypt-theme`, `release-polish`, `claim-reminder`, `third-app` (Library Lich, scaffolded by Kiro through bone-forge)
and `remove-friction`.

## Accessibility and offline

- Every screen of the three apps, the launcher and the gallery is checked with axe in the e2e suite, at desktop and
  phone sizes.
- Under `prefers-reduced-motion`, motion is off (all duration tokens drop to 0). The e2e suite tests this too.
- Status always pairs colour with a word and a glyph. The decay art is decorative (`aria-hidden`), and the number
  and stage pill next to it carry the meaning.
- Interactive targets are at least 44x44 px (checked in the gallery e2e). The schema contrast-checks theme colours.
- The production build registers a service worker that precaches the whole app, data included. Offline e2e tests
  load each app, go offline, reload and keep working.
- A network guard in each app's e2e tests records every request from the page and its service worker. A test fails
  if any request leaves the machine.

## Data and licences

- USDA FoodKeeper (Pantry Reaper): US Department of Agriculture, Food Safety and Inspection Service. It is a
  public domain US government work, listed as CC0 1.0 on data.gov. Snapshot retrieved 2026-11-17.
  - Details are in `apps/pantry-reaper/SOURCE.md`.
  - Shelf life is guidance, not a safety guarantee.
- CPSC Recalls (Warranty Wraith): US Consumer Product Safety Commission, via the SaferProducts.gov Recalls API.
  It is a public domain US government work (17 U.S.C. § 105). Snapshot of recalls from 2026-06-04 to 2026-11-12.
  - Credit: US Consumer Product Safety Commission. This app is not endorsed by CPSC, and it uses no recall
    photographs.
  - A match is a possible match to check against the notice. Details are in `apps/warranty-wraith/SOURCE.md`.
- **Fonts**: Inter, Fraunces and Space Grotesk, under the SIL Open Font License, self-hosted through
  `@fontsource-variable`. The thumbnails use the same bundled files.
- **Effects**: BorderBeam, ShimmerButton, AnimatedBeam, NumberTicker, BlurFade, MagicCard and Particles from
  [Magic UI](https://magicui.design) (MIT), ported to plain TypeScript and CSS in
  `packages/ossuary-core/src/ui/effects/`, with a credit line in each file. No React, no new dependency.

Both data snapshots are committed. Nothing fetches them at build, test or run time.

## Licence

MIT, see [LICENSE](LICENSE).
