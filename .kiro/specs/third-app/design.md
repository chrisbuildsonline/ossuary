# Design: third-app

## Overview

One new app made by the tool, plus wiring, tests and a container that serves `dist`. No change to `packages/ossuary-core`. No new dependency.

```
apps/library-lich/        scaffolded from the library-lich spec (bone.json is the only input)
apps/launcher/src/cards.ts   third card
tsconfig.json, package.json  reference and scripts, as printed by scaffold_app
scripts/build-dist.ts     builds dist/library-lich
scripts/preview-dist.ts   PORT and host
Dockerfile                test target and final target
docs/                     REMIX.md, DEVPOST.md with measured numbers
```

## Components and interfaces

- **Scaffold**: kiro-cli runs `scaffold_app` on the spec from `docs/REMIX.md` with name `library-lich`. It writes 11 files and never overwrites. Nothing in them is edited except as the printed steps say. The app has no `data/` and no `sources`.
- **Timing**: `time` around the kiro-cli call gives the wall clock. The handler alone is timed with the bun one-liner from `docs/REMIX.md`, run in a scratch folder so the repo is untouched. Both numbers are copied as measured.
- **Wiring**: the tsconfig reference, `dev:library-lich` and `build:library-lich` scripts (port 5175), then `bunx pnpm@10 install`. `cards.ts` gets a card built from the app's `bone.json`. `build-dist.ts` adds the app next to the other two.
- **Playwright**: a `library-lich` project in the Playwright config, with its web server on 5175 and specs in `apps/library-lich/e2e`. The launcher e2e uses the existing built-dist server.
- **`preview-dist.ts`**: reads `PORT` (default 4180) and listens on `0.0.0.0`. The port and host are exported or parsed by small functions so a test can call them.
- **Dockerfile**: a `test` stage with the current gate as `CMD`; a `build` stage that runs `bun run build`; a final stage that copies `dist` and the preview script, sets `EXPOSE 4180`, and runs `bun run preview`. The final stage is last, so it is the default target.

## Data models

None. The bone spec is the only new data.

## Error handling

`scaffold_app` refuses to overwrite and reports the problem. If the kiro-cli call fails, nothing is hand-written to replace it: fix the spec or the call and run it again. An invalid `PORT` falls back to 4180.

## Testing strategy

- The copied `spec.test.ts` runs in `bun run test`.
- `scripts/preview-dist.test.ts` checks the default port, the `PORT` override, the fallback and the `0.0.0.0` bind.
- `scripts/dockerfile.test.ts` is extended: a `test` target exists and runs the gate, the last stage serves, and `EXPOSE 4180` is present. The existing checks stay.
- Playwright `library-lich` project: add, detail, `.ics` download, axe at 1280 and 390 px, the crypt canvas, and a network guard.
- The launcher e2e opens the third card from `dist`, goes offline, reloads and checks that the app still works.
- Container check: build the default target, run it with `-p 4180:4180`, and `curl` each of the four paths for a 200.
- The gate is the final check.

## Decisions and alternatives

- **Scaffold through kiro-cli** rather than the bun one-liner, so the run proves the MCP path. The one-liner is used only to time the handler.
- **No data and no `sources`** rather than made-up loans, so the app claims nothing it cannot back.
- **Test and final targets in one Dockerfile** rather than two files, so `docker build --target test` and plain `docker build` share one install layer.
- **Bind `0.0.0.0`** because a container is unreachable from the host on loopback.
