# Tasks: third-app

Rules for every task: write the failing test first where code is involved, then the code, and keep the whole suite green before the next task. Requirement numbers refer to `requirements.md`.

- [x] 1. Scaffold
  - [x] 1.1 Run `scaffold_app` through kiro-cli with the `@bone-forge` server on the library-lich spec from `docs/REMIX.md`. Time the kiro-cli call, and time the handler alone with the bun one-liner in a scratch folder. Write no TypeScript by hand. _Requirements: 1.1, 1.2, 1.3, 2.1_

- [x] 2. Wiring
  - [x] 2.1 Add a failing test for three launcher cards, then apply the three printed steps (tsconfig reference, `dev:library-lich` and `build:library-lich` on port 5175, `pnpm install`), add the card in `cards.ts` and the build in `scripts/build-dist.ts`. _Requirements: 3.1, 3.2, 3.3, 4.1_

- [x] 3. End-to-end
  - [x] 3.1 Add the `library-lich` Playwright project and `apps/library-lich/e2e` (add, detail, calendar export, axe at 1280 and 390 px, crypt canvas, network guard), then extend the launcher e2e to open the third card and check it offline from `dist`. _Requirements: 4.2, 4.3_

- [ ] 4. Deploy
  - [x] 4.1 Write failing tests in `scripts/preview-dist.test.ts` for the `PORT` variable (default 4180) and the `0.0.0.0` bind, then change `scripts/preview-dist.ts`. _Requirements: 5.1, 5.3_
  - [ ] 4.2 Extend `scripts/dockerfile.test.ts` for the `test` target, the serving final target and `EXPOSE 4180`, then change the `Dockerfile`. Build the default target, run it, and check that `/`, `/pantry-reaper/`, `/warranty-wraith/` and `/library-lich/` answer 200. _Requirements: 5.2, 5.3, 5.4_

- [x] 5. Docs
  - [x] 5.1 Record the measured wall-clock and handler numbers in `docs/DEVPOST.md`, `README.md` and `docs/REMIX.md`, and update the app count and run commands to match the code. _Requirements: 2.2_

- [x] 6. Wrap-up
  - [x] 6.1 Run the full gate: `bun run test`, `bun run typecheck`, `bun run hook:boundary`, `bun run hook:spec` and `bun run e2e`. Fix every failure before closing the spec. _Requirements: 4.4_
