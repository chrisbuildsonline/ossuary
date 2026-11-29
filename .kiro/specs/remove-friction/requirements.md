# Requirements: remove-friction

## Introduction

Small changes that remove friction in Warranty Wraith and in the core import dialog: an optional retailer, a claim message that needs no editing, errors shown inline with a retry, a visible recall snapshot date, and a recall matcher that copes with plurals. The core changes are generic and domain-free. The wording lives in the apps.

## Requirement 1: Optional retailer (app)

**User story:** As a buyer, I want to save a purchase without saying where I bought it.

### Acceptance criteria

1.1 THE SYSTEM SHALL declare the `retailer` field (label "Bought at") in `apps/warranty-wraith/bone.json` without a `required` flag.

1.2 WHEN a purchase has no retailer, THE SYSTEM SHALL save it, evaluate it, import it from CSV and export it in a backup, with no error.

1.3 WHEN a purchase has no retailer, THE SYSTEM SHALL leave the retailer out of the detail meta line and out of the claim note.

1.4 THE SYSTEM SHALL leave the engine and the schema unchanged and free of domain words.

## Requirement 2: Claim message and alarm wording (app)

**User story:** As a buyer, I want a claim message that is ready to send and alarms that say what they are for.

### Acceptance criteria

2.1 THE SYSTEM SHALL NOT write a blank `The fault: ` line in `claimNote`.

2.2 THE SYSTEM SHALL write the closing line `Please let me know how to get it repaired or replaced.` in `claimNote`, just before `My receipt is attached.`.

2.3 THE SYSTEM SHALL write each alarm `DESCRIPTION` of the claim calendar file as `Warranty claim: <item>: N days left to claim`, with N = 90, 30 and 7.

2.4 THE SYSTEM SHALL do this by relabelling the stages of the warranty-only spec copy the app already builds. The core ICS export SHALL stay unchanged.

## Requirement 3: Inline error with a retry (core)

**User story:** As a user, I want to see what went wrong in the import dialog, and try again from there.

### Acceptance criteria

3.1 WHERE `oss-note` has `tone="error"`, THE SYSTEM SHALL give it `role="alert"` instead of `role="status"` and an alert glyph, with the same layout as the other tones.

3.2 WHEN the user activates the action of an `oss-note` with `tone="error"`, THE SYSTEM SHALL fire `oss-action`, as it does for the other tones.

3.3 IF `oss-import` cannot read a file or pasted text, or an import fails, THEN THE SYSTEM SHALL show the problem as an `oss-note` with `tone="error"` in the dialog body, with the action "Try again".

3.4 THE SYSTEM SHALL show that note on every step, at 390 px and at 1280 px.

3.5 WHEN the user activates "Try again", THE SYSTEM SHALL clear the input and, for Upload file, open the file picker again.

3.6 THE SYSTEM SHALL keep the core free of domain words.

## Requirement 4: Recall load and restore failures (app)

**User story:** As a buyer, I want to know when recall checks are not running, and why a restore failed.

### Acceptance criteria

4.1 THE SYSTEM SHALL load the bundled CPSC recall list with a dynamic import. The list SHALL stay a precached script, so it still works offline.

4.2 WHEN the load fails, THE SYSTEM SHALL show an `oss-note` with `tone="error"` in the home view that reads "Recall notices could not be loaded, so purchases are not checked for recalls." with the action "Try again".

4.3 WHEN the user activates "Try again", THE SYSTEM SHALL load the list again and match the purchases again.

4.4 WHEN Restore from file on the Backup screen fails, THE SYSTEM SHALL show an `oss-note` with `tone="error"` on the Backup screen with the reason and the action "Choose another file", and SHALL NOT show a toast.

## Requirement 5: Snapshot date (app)

**User story:** As a buyer, I want to see how recent the recall check is.

### Acceptance criteria

5.1 THE SYSTEM SHALL show the caption "Checked against the US CPSC recall list of 17 November 2026." in the home hero.

5.2 THE SYSTEM SHALL read the day from `retrievedOn` of the `cpsc_recalls` source in `bone.json` and format it without `Date`. The day SHALL NOT be repeated in code.

5.3 WHILE the recall load has failed, THE SYSTEM SHALL hide the caption.

## Requirement 6: Plural stemming in the recall matcher (app)

**User story:** As a buyer, I want "heaters" to match a recall of a "heater".

### Acceptance criteria

6.1 AFTER normalisation, THE SYSTEM SHALL give each token a plural stem, on both the item side and the recall side.

6.2 A token longer than 4 that ends in "ies" SHALL end in "y" instead.

6.3 A token that ends in "sses", "xes", "ches" or "shes" SHALL drop "es".

6.4 OTHERWISE a token longer than 3 that ends in "s", not after "s", "u" or "i", SHALL drop the "s".

6.5 THE SYSTEM SHALL match "heaters" with "heater" and "batteries" with "battery".

## Requirement 7: Tests and gate

**User story:** As a judge, I want each change covered by a test that failed first.

### Acceptance criteria

7.1 THE SYSTEM SHALL have a failing test written first for each of requirements 1 to 6, in `claim.test.ts`, `app.test.ts`, `match.test.ts` and `spec.test.ts` in `apps/warranty-wraith/src`, and in `oss-note.test.ts` and `oss-import.test.ts` in `packages/ossuary-core/src/ui/elements`.

7.2 THE SYSTEM SHALL have Playwright e2e tests in `apps/warranty-wraith/e2e` for the import error and the snapshot date.

7.3 THE SYSTEM SHALL pass `bun run test`, `bun run typecheck`, `bun run e2e`, `bun run hook:boundary` and `bun run hook:spec` before the spec is closed.
