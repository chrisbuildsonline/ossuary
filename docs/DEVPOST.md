# Devpost write-up: Ossuary

Every claim below names the file that backs it. `scripts/docs.test.ts` fails if a named path is missing or a
"fill in" placeholder is left. Numbers were measured on 2026-12-01 at the commit that added this text.

**Live demo:** https://chrisbuildsonline.github.io/ossuary/ (no account, nothing uploaded; each app, and each app
you raise, works offline after its first visit; the launcher and the summon page need the network). Repo: https://github.com/chrisbuildsonline/ossuary (MIT).

**The hook:** Warranty Wraith checks what you bought against 264 US CPSC recall notices, offline, and writes the
request for you: a return while the return window is open, the recall remedy (citing the notice) when a recall
matches, otherwise a warranty claim with item, model, shop, day and price (`apps/warranty-wraith/src/claim.ts`). Copy
it, email it, or tap "Add to calendar" to save a reminder on the last day. And any other thing that expires gets its own app in four seconds: type its
name on the launcher and press "Raise it". Every app is one bone.json on one skeleton.

## Inspiration

The TV that died a week after its warranty ran out. The milk you poured out. The library fine.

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
  build itself as JSON. Press "Raise it": the JSON keys fly as small chips into the parts of the app they build, the
  three real checks run (each row reads "Checking..." until its result is final), and the real app, already drawn
  with its sample items, grows from its panel to fill the screen above them, holds for about a second and settles
  back. On a desktop it grows while the checks tick in a row under it; on a phone the checks finish first, then it
  grows. The spec is validated with the same `parseBoneSpec` that bone-forge uses; the core boundary rules of the Kiro
  hook run in the browser over the core's own source (`scripts/boundary-rules.ts`); the engine counts a first item.
  Then the frame runs the real bone-forge template app on that spec, with its items in IndexedDB on the device
  (`tools/bone-forge/template/src/app.ts`), starting with three sample items, one already a ghost
  (`apps/launcher/src/summon/samples.ts`). It survives a reload, opens in its own tab and works offline
  (`apps/launcher/e2e/summon.spec.ts`). "Download bone.json" hands the same spec to bone-forge, and "Copy share link" puts it, compressed, in the address
  (`apps/launcher/src/summon/share.ts`); a shared link only fills the form, and nothing is saved until "Raise it" is pressed.
- **Pantry Reaper** (`apps/pantry-reaper`) tracks food. It maps 640 foods from the public USDA FoodKeeper data
  (`apps/pantry-reaper/SOURCE.md`, CC0) to a shelf life per storage method, counts down to spoilage, and explains each
  date with a trace of the rule that set it. Move buttermilk from the fridge to the freezer and the date jumps 83 days
  (`apps/pantry-reaper/e2e/demo.spec.ts`).
- **Warranty Wraith** (`apps/warranty-wraith`) tracks purchases: the return window and the warranty, side by side. It
  checks each purchase against 264 US CPSC recall notices bundled offline (`apps/warranty-wraith/SOURCE.md`, public
  domain), and "Claim reminder" opens a sheet with the written claim message and three buttons: Copy, Email (a ready mailto:
  with subject and body) and Add to calendar (an event on the warranty's last day). The message says "I can provide my
  receipt" and leaves the model out when there is none
  (`apps/warranty-wraith/src/claim.ts`).
- **Library Lich** (`apps/library-lich`) tracks library loans. Kiro scaffolded it through bone-forge from one spec
  (`apps/library-lich/bone.json`). Since then its `src/app.ts` is kept identical to the template's, its spec gained
  an end word ("Due"), and Kiro's agent added one test (`apps/library-lich/src/end-word.test.ts`). Its
  hourglass drains as a loan comes due; hover it and the sand falls, tap it and it turns over.

**Warn me.** Every app, and every app you raise, has an opt-in "Warn me" control
(`packages/ossuary-core/src/ui/elements/oss-alerts.ts`, spec `.kiro/specs/stage-alerts/requirements.md`). After you
allow notifications it sends one at once for the most urgent item (for example "Chicken thighs: eat today"), then
announces each stage change through the browser's Notification API. It works while the app
is open in a tab or as an installed app window. When it is closed nothing is sent, because there is no push server,
and the next open sends one catch-up summary; for a warning while it is closed, Add to calendar is the way.

The apps keep everything in IndexedDB on the device, work offline as installable PWAs, and fetch nothing over the
network at run time; a network guard in every e2e test fails on any request that leaves the machine. Nothing uses AI
at run time.

## How we built it

**Kiro called its own MCP tool to make an app.** bone-forge (`tools/bone-forge`, registered in
`.kiro/settings/mcp.json`) is our MCP server: `validate_spec`, `preview_countdown`, `scaffold_app`. In a logged run,
Kiro called `validate_spec`, then `scaffold_app`, which wrote the 11 files of a new app folder, then
`preview_countdown` (`docs/kiro-runs/scaffold-passport-keeper.txt`: `[tool] Running: @bone-forge/scaffold_app`); we
kept the transcript and removed the scratch folder. Library Lich was scaffolded the same way earlier (15.4 s; that
session predates our run logs), and `docs/kiro-runs/mcp-library-lich.txt` shows Kiro checking its spec with the
same server.

**Spec, failing test, code: Kiro's loop, in the transcripts.** A custom agent, `bone-builder`
(`.kiro/agents/bone-builder.json`, written by kiro-cli), takes a spec's `.kiro/specs/stage-alerts/tasks.md` (or another) and does each task in order: amend
the spec when the ask is new, write the failing test, see it fail, write the code, run the whole suite, tick the
task. That is how Kiro built the summon feature (`docs/kiro-runs/summon-build-1.txt` to
`docs/kiro-runs/summon-build-5.txt`), all seven rounds of fixes our own jurors asked for
(`docs/kiro-runs/summon-fix-1.txt`, `docs/kiro-runs/summon-fix-2.txt`, `docs/kiro-runs/hero-raise.txt`,
`docs/kiro-runs/app-wording.txt`, `docs/kiro-runs/warn-now.txt`, `docs/kiro-runs/app-look.txt`, `docs/kiro-runs/finale.txt`,
`docs/kiro-runs/share-link.txt`, `docs/kiro-runs/claim-sheet.txt`, `docs/kiro-runs/launcher-motion.txt`,
`docs/kiro-runs/finale-real.txt`, `docs/kiro-runs/recall-claim.txt`, `docs/kiro-runs/richer-apps.txt`) and the "Warn me" alerts from a new spec (`docs/kiro-runs/stage-alerts.txt`). The
jurors' finds were real: a green tick next to "76 core files mention name", then "4 core files mention smoke,
battery" (words from the candle motif's art), a typed name that kept Passport's 10 years, a 4-month item reading "Last
days", small bones and an empty app at the end. It also
amended its own spec when the design asked for more: the effects ported from Magic UI (MIT) into plain TypeScript and
CSS, and the launcher hero (`docs/kiro-runs/summon-spec-effects.txt`).

**Agent hooks that fire.** `bone-builder` has `userPromptSubmit`, `postToolUse` and `stop` hooks that only append a
line (time, hook, `git diff --stat` total) to `docs/kiro-runs/hook-log.txt`. Since they were added they fired
14, 1,567 and 14 times (userPromptSubmit, postToolUse, stop), one prompt and one stop per run over fourteen bone-builder runs; most of them ran two or three at a time, so their lines interleave.

**Walls around the agent.** It may run five exact commands (`bun run test`, `bun run test:one`,
`bun run typecheck`, `bun run hook:boundary`, `bun run hook:spec`), may not write the scripts or test configs those
commands run, and trusts no write or shell tool. Every other command it tried (`cat >>`, `echo`, `echo skip`) was
refused and logged. It runs on the developer's machine, so these are guard rails, not a sandbox.

**Share.** By `git blame` at HEAD (`scripts/kiro-share.ts`), Kiro wrote 43% of the repo's lines: nearly all of
`.kiro/` and 37% of the code and tests. Claude Code (the reviewer) wrote the code of the earlier features from
Kiro's specs, ran the Playwright suite the agent may not run and fixed what broke; the README has the step-by-step
who-built-what table.

**Specs, steering, IDE hooks.** Specs first, every time: the skeleton contract
(`.kiro/specs/skeleton-contract/requirements.md`) named the schema, the pure engine, the store, the UI and the
iCalendar exporter before any code. Specs are markdown so a person reviews them in a pull request, an agent reads them
as instructions, and a test, a task and a commit can all point at the same numbered requirement. Steering holds the
rules every session follows (`.kiro/steering/tech.md`). Three Kiro IDE hooks (`.kiro/hooks/core-boundary.kiro.hook`
and two more) are written for the IDE's on-save trigger; we built with the CLI (kiro-cli 2.33), so they were never run
in the IDE, and in the CLI the same checks are the agent's only commands. Kiro powers were not used. Property-based
testing: fast-check in 26 test files, so no language model touches a date (`packages/ossuary-core/src/engine/properties.test.ts`).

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

Measured test counts from one full `bun run test` run: 2,015 unit and property tests in 154 files, all
passing, plus the core suite again under 3 time zones (UTC, America/New_York, Pacific/Auckland; 1,097 tests
each). `bun run e2e` adds 259 Playwright tests that drive the three apps, the summon flow, the launcher and the
component gallery in a real browser, with axe at desktop and phone sizes.

Library Lich took one Kiro call: kiro-cli read the spec, called bone-forge's `validate_spec` and then `scaffold_app`,
which wrote the 11 files of `apps/library-lich`. A fourth app is one press of "Raise it" on the launcher.

## What we learned

Writing the contract as a Kiro spec before any code forced us to name the seams, and that made each new app cheap.
Steering is the right place for the rule that the core stays domain-free, and hooks are most useful as guardrails.
An agent builds well from a numbered spec, and its run logs make the claim checkable.

## What's next

Publish the skeleton as a template repository, a gallery of shared bone specs (pet vaccinations, certificate
renewals), encrypted backups (today's backup file is plain JSON), and warnings that reach you while the app is
closed (today's "Warn me" needs the app open; that needs a push server, which a local-first app does not have yet).

## Data sources

USDA FSIS FoodKeeper (CC0) and the US CPSC Recalls API (public domain, US government work). Both snapshots are committed
with their retrieval day (`apps/pantry-reaper/SOURCE.md`, `apps/warranty-wraith/SOURCE.md`). Effects ported from
Magic UI (MIT). Fonts: Inter, Fraunces and Space Grotesk (SIL Open Font License).
