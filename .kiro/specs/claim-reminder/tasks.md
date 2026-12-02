# Tasks: claim-reminder

Rules for every task: write the failing test first where code is involved, then the code, and keep the whole suite green before the next task. Requirement numbers refer to `requirements.md`.

- [x] 1. Core
  - [x] 1.1 Write the failing core test (ical.js reads `DESCRIPTION` back with escaping and folding; absent, `''` and `undefined` `describe` leave the output unchanged). Then add the `describe` option to `exportIcs`. _Requirements: 1.1, 1.2, 1.3, 1.4, 4.2_

- [x] 2. Claim message
  - [x] 2.1 Write `apps/warranty-wraith/src/claim.test.ts` first, then `claim.ts` with `claimNote(values, warrantyEnds)`. _Requirements: 2.1, 2.2, 2.3, 2.4, 4.3_

- [x] 3. Button and download
  - [x] 3.1 Write the `app.test.ts` cases first (button shown, hidden when lapsed, download content, toast). Then add the `Claim reminder` button and the download. _Requirements: 3.1, 3.2, 3.3, 3.4, 4.3_

- [x] 4. Demo and write-up
  - [x] 4.1 Add the claim step to `apps/warranty-wraith/e2e/demo.spec.ts`, then update the Devpost write-up and `docs/DEMO.md` to describe the feature as built. _Requirements: 4.1, 4.4_

- [ ] 5. Wrap-up
  - [ ] 5.1 Run the full gate: `bun run test`, `bun run typecheck`, `bun run hook:boundary`, `bun run hook:spec` and `bun run e2e`. Fix every failure before closing the spec. _Requirements: 4.5_


Amendment tasks (claim sheet, receipt wording, done label). Each task: failing test, code, `bun run test`, `bun run typecheck`, then tick. Task 5.1 stays last in time: the reviewer runs `bun run e2e` for it.

- [x] 6. Receipt wording
  - [x] 6.1 Change `claim.test.ts` first: the closing lines are `Please let me know how to get it repaired or replaced.` then `I can provide my receipt.`, the text never contains `attached`, and a note without a model has no `model` words and keeps every other line. See it fail. Then change `claim.ts`. _Requirements: 2.2, 2.5, 7.2_

- [x] 7. Core sheet for text
  - [x] 7.1 Write the failing `oss-sheet` tests (next to `sheet-trace.test.ts`): `showText` heading, readable text with line breaks, actions in order, `oss-sheet-action` with the id and the sheet still open, an `href` action is an `<a>` with that href, `say` fills the `role="status"` line, `selectText` selects the text. Then add `showText`, `say` and `selectText` to `oss-sheet.ts` with tokens only. _Requirements: 5.1, 5.2, 5.3, 7.1_
  - [x] 7.2 Write the failing tests for Escape and `Close`: the sheet closes, `oss-cancel` fires once, focus returns to the opener, and Tab stays inside. Then make them pass. _Requirements: 5.4, 7.1_

- [x] 8. Claim sheet in Warranty Wraith
  - [x] 8.1 Write the failing `app.test.ts` cases: clicking `Claim reminder` opens the sheet with the message and downloads nothing; the actions are `Copy`, `Email`, `Add to calendar`. Then replace the direct download with `sheet.showText`. _Requirements: 3.5, 5.5, 7.2_
  - [x] 8.2 Write the failing cases for `Copy` (writes the message, says `Copied`) and for a blocked clipboard (text selected, `Select the text and copy it`). Then add the clipboard glue. _Requirements: 5.6, 7.2_
  - [x] 8.3 Write the failing case for the `mailto:` link (subject `Warranty claim: <item>` and the message, both encoded, read back with `decodeURIComponent`). Then add it. _Requirements: 5.7, 7.2_
  - [x] 8.4 Move the existing download cases to the sheet's `Add to calendar` (file name, one event, three alarms, description, toast, sheet stays open), and add the Escape and `Close` focus cases (focus is on `Claim reminder`). Then wire the action and the focus return. _Requirements: 3.3, 3.4, 5.8, 5.9, 7.2_

- [x] 9. Done label from the spec
  - [x] 9.1 Write the failing schema tests (`copy.doneLabel` accepted, 81 characters rejected, unknown copy field still rejected, `bone-spec.schema.json` equal to the generated schema). Then add the field to `copySchema` and to `bone-spec.schema.json`. _Requirements: 6.1, 6.5, 7.1_
  - [x] 9.2 Write the failing template test (a spec with `copy.doneLabel` shows it as the primary pill, and the default is `Done`). Then make `tools/bone-forge/template/src/app.ts` read it, and copy that file to `apps/library-lich/src/app.ts` so they stay identical. _Requirements: 6.2, 6.4_
  - [x] 9.3 Write the failing spec and app tests: `copy.doneLabel` is `Used it` in Pantry Reaper, `Returned or replaced` in Warranty Wraith and `Returned` in Library Lich, and each detail pill shows it. Then set it in the three `bone.json` files and read it in the Pantry Reaper and Warranty Wraith apps. _Requirements: 6.2, 6.3_

- [x] 10. e2e and gate for the amendment
  - [x] 10.1 Update the e2e expectations (`warranty-wraith.spec.ts`, `demo.spec.ts`, `apps/library-lich/e2e`) and add the claim sheet e2e case. Not run by the agent. _Requirements: 7.3_
  - [x] 10.2 Run `bun run test`, `bun run typecheck`, `bun run hook:boundary` and `bun run hook:spec`. _Requirements: 4.5_
