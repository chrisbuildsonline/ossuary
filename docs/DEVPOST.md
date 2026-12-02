# Devpost write-up: Ossuary

Every claim below names the file that backs it. `scripts/docs.test.ts` fails if a named path is missing or a
"fill in" placeholder is left. Numbers were measured on 2026-12-01 at the commit that added this text.

**Live demo:** https://chrisbuildsonline.github.io/ossuary/ (no account, nothing uploaded; each app, and each app
you raise, works offline after its first visit; the launcher and the summon page need the network). Repo: https://github.com/chrisbuildsonline/ossuary (MIT).

## Inspiration

The milk you poured out. The TV that died a week after its warranty ran out. The library fine.

Everything we own expires, and nothing warns us. Each of those losses has the same shape: an item, a start date, a
lifespan, a few warning thresholds and a moment it dies. People rebuild that tracker from scratch for every kind of
thing, or live in a spreadsheet. The Skeleton Crew category asks for a lean template proven by distinct apps, and
this problem fits it exactly.

## What it does

Ossuary is a skeleton: a lifespan engine, a local-first store, a crypt-themed web-component UI and a calendar export,
all driven by one declarative bone spec per app (`packages/ossuary-core`). Three apps prove it, and a fourth is one
click away:

- **Raise a new app** (`apps/launcher/summon.html`). Name a thing that expires (Passport, Gym pass, Sourdough
  starter, Car inspection, or your own), give it one to four lifespans, a motif and a palette, and watch the bone spec
  build itself as JSON. Press "Raise it": bones fly out of the JSON and snap into an app frame, and three real checks
  tick. The spec is validated with the same `parseBoneSpec` that bone-forge uses; the core boundary rules of the Kiro
  hook run in the browser over the core's own source (`scripts/boundary-rules.ts`); the engine counts a first item.
  Then the frame runs the real bone-forge template app on that spec, with its items in IndexedDB on the device
  (`tools/bone-forge/template/src/app.ts`), starting with three sample items, one already a ghost
  (`apps/launcher/src/summon/samples.ts`). It survives a reload, opens in its own tab and works offline
  (`apps/launcher/e2e/summon.spec.ts`). "Download bone.json" hands the same spec to bone-forge.
- **Pantry Reaper** (`apps/pantry-reaper`) tracks food. It maps 640 foods from the public USDA FoodKeeper data
  (`apps/pantry-reaper/SOURCE.md`, CC0) to a shelf life per storage method, counts down to spoilage, and explains each
  date with a trace of the rule that set it. Move buttermilk from the fridge to the freezer and the date jumps 83 days
  (`apps/pantry-reaper/e2e/demo.spec.ts`).
- **Warranty Wraith** (`apps/warranty-wraith`) tracks purchases: the return window and the warranty, side by side. It
  checks each purchase against 264 US CPSC recall notices bundled offline (`apps/warranty-wraith/SOURCE.md`, public
  domain), and a Claim reminder saves a calendar event on the warranty's last day with a ready-to-send claim message
  (`apps/warranty-wraith/src/claim.ts`).
- **Library Lich** (`apps/library-lich`) tracks library loans. No code was written for it by hand: Kiro scaffolded it
  through bone-forge from one spec (`apps/library-lich/bone.json`), and its source files are the template. Its
  hourglass drains as a loan comes due; hover it and the sand falls, tap it and it turns over.

**Warn me.** Every app, and every app you raise, has an opt-in "Warn me" control
(`packages/ossuary-core/src/ui/elements/oss-alerts.ts`, spec `.kiro/specs/stage-alerts/requirements.md`). After you
allow notifications it announces each stage change through the browser's Notification API. It works while the app
is open in a tab or as an installed app window. When it is closed nothing is sent, because there is no push server,
and the next open sends one catch-up summary; for a warning while it is closed, Add to calendar is the way.

The apps keep everything in IndexedDB on the device, work offline as installable PWAs, and fetch nothing over the
network at run time; a network guard in every e2e test fails on any request that leaves the machine. Nothing uses AI
at run time.

## How we built it

Kiro specs first, every time. The skeleton contract (`.kiro/specs/skeleton-contract/requirements.md`) named the bone
spec schema, the pure lifespan engine, the store, the UI elements and the iCalendar exporter before any code. Each app
then got a small spec that lists only its bone spec, data mapping and screens.

The summon feature was built by Kiro itself. A custom agent, `bone-builder` (`.kiro/agents/bone-builder.json`, written
by kiro-cli), read the spec (`.kiro/specs/summon-an-app/tasks.md`) and did its tasks in order: failing test, code,
the whole suite, tick. Its runs are saved unedited (`docs/kiro-runs/summon-build-1.txt` to
`docs/kiro-runs/summon-build-5.txt`). The agent may run five exact commands and cannot write the scripts or test
configs those commands run; I (Claude Code) reviewed each run, ran the Playwright suite the agent may not run, and
fixed what broke. The README has the full who-built-what table, step by step.

When our own juror tried it and found five faults (a green tick next to "76 core files mention name", a typed name
that kept the preset's lifespan, an empty app at the end, small bones, no scroll on desktop), Kiro amended its spec
first (Requirements 14 to 18), then wrote the failing tests, then the code (`docs/kiro-runs/summon-fix-1.txt`). The
agent now has `userPromptSubmit`, `postToolUse` and `stop` hooks that only append a line to
`docs/kiro-runs/hook-log.txt`; in that run they fired 1, 125 and 1 times. By `git blame` at HEAD
(`scripts/kiro-share.ts`), Kiro wrote 34% of the repo's lines: nearly all of `.kiro/` and 28% of the code
and tests.

A second juror found more: "Smoke alarm battery" gave a green tick next to "4 core files mention smoke, battery"
(the words come from the candle motif's art), a typed name still kept Passport's 10 years, and a 4-month item read
"Last days". Kiro fixed those the same way, spec first (`docs/kiro-runs/summon-fix-2.txt`), and built the "Warn me"
alerts end to end from a new spec (`docs/kiro-runs/stage-alerts.txt`).

Kiro also amended its own spec when the design asked for more: the effects ported from Magic UI (MIT) into plain
TypeScript and CSS (`packages/ossuary-core/src/ui/effects/border-beam.ts` and six more) and the launcher hero with the
stakes line (`docs/kiro-runs/summon-spec-effects.txt`).

A custom MCP server, bone-forge (`tools/bone-forge`, registered in `.kiro/settings/mcp.json`), validates a spec,
previews countdowns and scaffolds a new app folder. Three Kiro IDE hooks (`.kiro/hooks/core-boundary.kiro.hook` and
two more) are written for the IDE's on-save trigger: engine tests, the core boundary check and bone spec validation.
We built with the CLI, so they were never run in the IDE; in the CLI those same checks are the only commands the
agent may run. The agent's own CLI hooks did fire, and every firing is a line in `docs/kiro-runs/hook-log.txt`.

Which Kiro: everything was built with the Kiro CLI (kiro-cli 2.33), not the IDE or Kiro Web. Kiro powers were not
used. Property-based testing: yes, fast-check in 22 test files, from the date engine to the spec builder. Steering holds the rules every session follows
(`.kiro/steering/tech.md`). Specs are markdown so that a person reviews them in a pull request and an agent reads
them as instructions, and so a test, a task and a commit can all point at the same numbered requirement.

The date math is deterministic and covered by property tests (`packages/ossuary-core/src/engine/properties.test.ts`),
so no language model touches a number.

## Challenges

Deciding what belongs in the skeleton and what in the app. Domain rules became generic rule types in the bone spec
(`packages/ossuary-core/src/engine/rules.ts`), and two guardrails keep it that way: the boundary hook fails if the core
imports an app or picks up a domain word (`scripts/check-boundary.ts`), and the summon page runs that same check live.
Mapping messy public data was the other: FoodKeeper mixes ranges, units and "Package use-by date" text, so the mapper
converts what it can and skips the rest with a reason. Plain milk has no fridge number there, which is why the demo
uses buttermilk (`docs/DEMO.md`).

Making an agent build safely was a third. The runner refuses write or shell trust unless asked (`scripts/kiro-run.ts`),
and the agent's allowlist is exact commands only. Three times the agent tried something else (`cat >>`, `echo`,
`echo skip`); all three were refused and logged.

## Accomplishments

Measured test counts from one full `bun run test` run: 1,671 unit and property tests in 142 files, all
passing, plus the core suite again under 3 time zones (UTC, America/New_York, Pacific/Auckland; 1,020 tests
each). `bun run e2e` adds 213 Playwright tests that drive the three apps, the summon flow, the launcher and the
component gallery in a real browser, with axe at desktop and phone sizes.

Library Lich took one Kiro call: kiro-cli read the spec, called bone-forge's `validate_spec` and then `scaffold_app`,
which wrote the 11 files of `apps/library-lich`. A fifth app is one press of "Raise it" on the summon page.

## What we learned

Writing the contract as a Kiro spec before any code forced us to name the seams, and that made each new app cheap.
Steering is the right place for the rule that the core stays domain-free, and hooks are most useful as guardrails.
An agent builds well from a numbered spec, and its run logs make the claim checkable.

## What's next

Publish the skeleton as a template repository, a gallery of shared bone specs (pet vaccinations, certificate
renewals), encrypted backups (today's backup file is plain JSON), and opt-in reminders through the browser's
notification APIs.

## Data sources

USDA FSIS FoodKeeper (CC0) and the US CPSC Recalls API (public domain, US government work). Both snapshots are committed
with their retrieval day (`apps/pantry-reaper/SOURCE.md`, `apps/warranty-wraith/SOURCE.md`). Effects ported from
Magic UI (MIT). Fonts: Inter, Fraunces and Space Grotesk (SIL Open Font License).
