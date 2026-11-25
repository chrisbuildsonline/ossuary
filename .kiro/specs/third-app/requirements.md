# Requirements: third-app

## Introduction

Prove the skeleton with a third app, Library Lich, a library-loan tracker made by bone-forge. The gate is `bun run test`, `bun run typecheck`, `bun run e2e`, `bun run hook:boundary` and `bun run hook:spec`.

## Requirement 1: Library Lich is scaffolded, not written

**User story:** As a judge, I want the third app to come from the tool, so that I can see the skeleton is reusable.

### Acceptance criteria

1.1 THE SYSTEM SHALL create `apps/library-lich` with the bone-forge MCP tool `scaffold_app`, called through kiro-cli with the `@bone-forge` server, from the `library-lich` spec printed in `docs/REMIX.md`.

1.2 THE SYSTEM SHALL have `apps/library-lich/bone.json` as the only app-specific input. The template files SHALL be used unchanged, and no app-specific TypeScript SHALL be written by hand.

1.3 THE SYSTEM SHALL ship no data in Library Lich and no `sources` entry, because library loans have no public dataset. Nothing in the app SHALL claim real data.

## Requirement 2: The scaffold is timed

**User story:** As a reader, I want measured numbers, not estimates.

### Acceptance criteria

2.1 THE SYSTEM SHALL time the real run of 1.1 two ways: the wall clock of the kiro-cli call, and the `scaffold_app` handler alone, measured with the bun one-liner from `docs/REMIX.md` in a scratch folder.

2.2 THE SYSTEM SHALL record both numbers, as measured, in `docs/DEVPOST.md`, `README.md` and `docs/REMIX.md`.

## Requirement 3: Wiring and launcher

**User story:** As a user, I want the third app reachable from the launcher and the build.

### Acceptance criteria

3.1 THE SYSTEM SHALL apply the three steps `scaffold_app` prints: a tsconfig reference, `dev:library-lich` and `build:library-lich` scripts on port 5175, and `pnpm install`.

3.2 THE SYSTEM SHALL show three app cards in the launcher, listed in `apps/launcher/src/cards.ts`.

3.3 THE SYSTEM SHALL build Library Lich into `dist/library-lich` in `scripts/build-dist.ts`.

## Requirement 4: Tests

**User story:** As the maintainer, I want the third app held to the same bar as the first two.

### Acceptance criteria

4.1 THE SYSTEM SHALL run the copied `spec.test.ts` of Library Lich in `bun run test`.

4.2 THE SYSTEM SHALL have a Playwright project `library-lich` (`apps/library-lich/e2e`) that covers adding an item, the detail view, calendar export, axe with no violations at 1280 and 390 px, the crypt canvas, and no request leaving the machine.

4.3 THE SYSTEM SHALL have a launcher e2e test that opens the third card and checks that the app works offline from `dist`.

4.4 THE SYSTEM SHALL pass `hook:spec` and `hook:boundary`.

## Requirement 5: Deploy

**User story:** As a judge, I want to run the built site from one container.

### Acceptance criteria

5.1 THE SYSTEM SHALL have `scripts/preview-dist.ts` serve on the `PORT` environment variable, default 4180, bound to `0.0.0.0`.

5.2 THE SYSTEM SHALL have a `Dockerfile` with a `test` target that runs the gate (`docker build --target test`) and a default final target that builds `dist` and serves it, with `EXPOSE 4180`.

5.3 THE SYSTEM SHALL check 5.1 in `scripts/preview-dist.test.ts` and 5.2 in `scripts/dockerfile.test.ts`.

5.4 WHEN the final container runs, THE SYSTEM SHALL answer 200 for `/`, `/pantry-reaper/`, `/warranty-wraith/` and `/library-lich/`.
