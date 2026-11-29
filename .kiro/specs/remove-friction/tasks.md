# Tasks: remove-friction

Rules for every task: write the failing test first where code is involved, then the code, and keep the whole suite green before the next task. Requirement numbers refer to `requirements.md`.

- [x] 1. Optional retailer
  - [x] 1.1 Test first in `spec.test.ts` and `app.test.ts` (no `required` flag; save, evaluate, import and export without it; meta line and claim note leave it out). Then remove `required` from `retailer` in `bone.json`. _Requirements: 1.1, 1.2, 1.3, 1.4, 7.1_

- [x] 2. Claim message and alarms
  - [x] 2.1 Test first in `claim.test.ts` and `app.test.ts` (no `The fault: ` line, closing line before the receipt line, alarm descriptions for 90, 30 and 7). Then change `claimNote` and relabel the stages of the warranty-only spec copy. _Requirements: 2.1, 2.2, 2.3, 2.4, 7.1_

- [x] 3. Inline error with a retry (core)
  - [x] 3.1 Test first in `oss-note.test.ts` and `oss-import.test.ts` (role, glyph, action, error note on every step at both widths, Try again). Then add `tone="error"` to `oss-note` and the error note to `oss-import`. _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 7.1_
  - [x] 3.2 Add the Playwright e2e for the import error in `apps/warranty-wraith/e2e`. _Requirements: 7.2_

- [x] 4. Recall load and restore failures
  - [x] 4.1 Test first in `app.test.ts` (load failure note, retry re-matches, restore failure note with no toast). Then switch to the dynamic import and add both notes. _Requirements: 4.1, 4.2, 4.3, 4.4, 7.1_

- [x] 5. Snapshot date
  - [x] 5.1 Test first in `app.test.ts` (caption text, day read from `retrievedOn`, hidden on load failure). Then add the caption to the home hero. _Requirements: 5.1, 5.2, 5.3, 7.1_
  - [x] 5.2 Add the Playwright e2e for the snapshot date in `apps/warranty-wraith/e2e`. _Requirements: 7.2_

- [x] 6. Plural stemming
  - [x] 6.1 Test first in `match.test.ts` ("heaters" with "heater", "batteries" with "battery", the other stem rules). Then add the stem step to the matcher. _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 7.1_

- [x] 7. Wrap-up
  - [x] 7.1 Run the full gate: `bun run test`, `bun run typecheck`, `bun run e2e`, `bun run hook:boundary` and `bun run hook:spec`. Fix every failure before closing the spec. _Requirements: 7.3_
