# Requirements: claim-reminder

## Introduction

A ready-to-send warranty claim reminder in Warranty Wraith. From a purchase that is still under warranty, the user downloads a calendar file whose event carries a claim message to paste into an email. The core change is generic. The wording lives in the app.

## Requirement 1: Event description in calendar export (core)

**User story:** As an app author, I want to attach text to an exported event without the core knowing what the text is about.

### Acceptance criteria

1.1 THE SYSTEM SHALL accept an optional `describe(entry, lifespan)` callback in the `opts` of `exportIcs` in `packages/ossuary-core/src/ics/export-ics.ts`.

1.2 WHEN `describe` returns a non-empty string, THE SYSTEM SHALL add a `DESCRIPTION` property to that event, with RFC 5545 TEXT escaping and the same line folding as the other properties.

1.3 WHEN `describe` is absent, or returns an empty string or `undefined`, THE SYSTEM SHALL produce output byte-identical to the output before this change.

1.4 THE SYSTEM SHALL keep the core free of domain words and of `Date` use in its pure layers.

## Requirement 2: Claim message (app)

**User story:** As a buyer, I want a claim message I can paste into an email without editing the layout.

### Acceptance criteria

2.1 THE SYSTEM SHALL export a pure function `claimNote(values, warrantyEnds)` from `apps/warranty-wraith/src/claim.ts` that returns plain text.

2.2 THE SYSTEM SHALL write in that text: a greeting, the item name, the model and price when present, where and when it was bought, the day the warranty ends, the closing line `Please let me know how to get it repaired or replaced.`, and, just after it, the line `I can provide my receipt.`. The text SHALL NOT say `My receipt is attached.` (nothing is attached) and SHALL NOT contain a blank `The fault: ` line. The retailer is optional, so the words about where it was bought are left out when it is empty.

2.5 WHEN the item has no model (the field is missing or empty), THE SYSTEM SHALL leave out the model line, that is the words `(model ...)`, and keep every other line unchanged.

2.3 THE SYSTEM SHALL write days as, for example, `5 November 2026`, from the `YYYY-MM-DD` string without a `Date` object, so no time zone changes the day.

2.4 WHEN a field is missing or empty, THE SYSTEM SHALL leave out its words. The text SHALL NOT contain `undefined`, `null`, or an empty label.

## Requirement 3: Claim reminder button (app)

**User story:** As a buyer, I want one click to put the claim deadline and message in my calendar.

### Acceptance criteria

3.1 WHILE the warranty has not lapsed, THE SYSTEM SHALL show a ghost button `Claim reminder` with `data-action="claim"` next to `Add to calendar` in the purchase detail.

3.2 WHEN the warranty has lapsed, THE SYSTEM SHALL NOT show the button.

3.3 WHEN the user chooses `Add to calendar` in the claim sheet (requirement 5), THE SYSTEM SHALL download `warranty-wraith-claim.ics` with one all-day event for the warranty lifespan only, the summary `Warranty claim: <item>`, the core stage alarms (90, 30 and 7 days before) with claim wording, so each alarm `DESCRIPTION` reads `Warranty claim: <item>: N days left to claim` (N = 90, 30 or 7), and the `claimNote` text as `DESCRIPTION`.

3.4 WHEN the file has been saved, THE SYSTEM SHALL show the toast `Claim reminder saved`.

3.5 WHEN the user clicks `Claim reminder`, THE SYSTEM SHALL open the claim sheet and SHALL NOT download anything yet.

## Requirement 4: Docs and tests

**User story:** As a judge, I want the write-up to match what the app does.

### Acceptance criteria

4.1 THE SYSTEM SHALL describe the feature in the Devpost write-up and in `docs/DEMO.md` only as built.

4.2 THE SYSTEM SHALL have a core unit test in which ical.js reads `DESCRIPTION` back, and which shows that an absent `describe` leaves the output unchanged.

4.3 THE SYSTEM SHALL have `apps/warranty-wraith/src/claim.test.ts` and `app.test.ts` cases for: button shown, button hidden when lapsed, and the downloaded content.

4.4 THE SYSTEM SHALL have a step in `apps/warranty-wraith/e2e/demo.spec.ts` that downloads the claim file and reads its description.

4.5 THE SYSTEM SHALL pass the gate before the spec is closed.

## Requirement 5: Claim sheet (core sheet, app wiring)

**User story:** As a buyer, I want to read the claim message, then copy it, email it or put it in my calendar, without leaving the purchase.

### Acceptance criteria

5.1 THE SYSTEM SHALL give `<oss-sheet>` in core a generic `showText({ title, text, actions })` method that opens the same modal side sheet (bottom sheet on a phone) as the add and edit sheets, with the title in the heading, `text` as readable text with its line breaks kept, a `Close` icon button, and one foot button per action. An action has an `id`, a `label`, an optional `icon` and an optional `href`. The core SHALL NOT know what the text is about.

5.2 WHEN an action without `href` is activated, THE SYSTEM SHALL emit `oss-sheet-action` with `{ id }` and keep the sheet open. An action with `href` SHALL be a real link (`<a>`) styled as a ghost button.

5.3 THE SYSTEM SHALL give `<oss-sheet>` a `say(message)` method that shows the message in a `role="status"` line inside the sheet, and a `selectText()` method that selects the text, so a person can copy it by hand.

5.4 WHEN the user presses Escape or `Close`, THE SYSTEM SHALL close the sheet, emit `oss-cancel` and return focus to the element that was focused when it opened. Focus stays trapped in the sheet while it is open.

5.5 THE SYSTEM SHALL show the claim sheet from the `Claim reminder` button, titled `Claim reminder`, with the `claimNote` text, and the actions `Copy`, `Email` and `Add to calendar` in that order. `Copy` is the primary pill of the sheet.

5.6 WHEN the user chooses `Copy`, THE SYSTEM SHALL write the message with `navigator.clipboard.writeText` and say `Copied` in the sheet status line. IF the clipboard is missing or refuses, THEN THE SYSTEM SHALL select the text (`selectText()`) and say `Select the text and copy it`.

5.7 THE SYSTEM SHALL make `Email` a link whose `href` is `mailto:?subject=<s>&body=<b>`, where `<s>` is `Warranty claim: <item>` and `<b>` is the claim message, each passed through `encodeURIComponent`.

5.8 WHEN the user chooses `Add to calendar` in the sheet, THE SYSTEM SHALL do what requirement 3.3 and 3.4 say. The sheet stays open.

5.9 WHEN the sheet closes by Escape or `Close`, THE SYSTEM SHALL leave focus on the `Claim reminder` button.

## Requirement 6: Label of the primary action (core copy field, apps)

**User story:** As an app author, I want to word the primary action of the detail screen for my own subject, so it is clear in every app.

### Acceptance criteria

6.1 THE SYSTEM SHALL accept an optional `copy.doneLabel` (1 to 80 characters, like the other copy fields) in the bone spec schema and in `bone-spec.schema.json`. An unknown `copy` field SHALL still be rejected.

6.2 WHEN `copy.doneLabel` is absent, THE SYSTEM SHALL show the label each app and the bone-forge template used before: `Used it` in Pantry Reaper, `Done with it` in Warranty Wraith and `Done` in the template. The core has no default of its own.

6.3 THE SYSTEM SHALL set `copy.doneLabel` to `Used it` in Pantry Reaper, `Returned` in Warranty Wraith and `Returned` in Library Lich, and each app's detail primary pill SHALL show it.

6.4 THE SYSTEM SHALL have the bone-forge template read `copy.doneLabel` (default `Done`), and `apps/library-lich/src/app.ts` SHALL stay byte-identical to `tools/bone-forge/template/src/app.ts`.

6.5 THE SYSTEM SHALL keep the core free of domain words, including in the field's name, comments and tests.

## Requirement 7: Tests for the amendment

### Acceptance criteria

7.1 THE SYSTEM SHALL have core tests for `showText` (heading, text, actions, event, link, status, select, Escape and Close focus return) and for the schema field.

7.2 THE SYSTEM SHALL have `claim.test.ts` cases for the receipt line and the missing model, and `app.test.ts` cases for the sheet, `Copy` (done and blocked), the `mailto:` link, the calendar download from the sheet, and the new primary label.

7.3 THE SYSTEM SHALL have the e2e expectations in `apps/warranty-wraith/e2e` and `apps/library-lich/e2e` updated for the new labels, and an e2e case for the claim sheet. The agent cannot run Playwright, so the reviewer runs them.


## Amendment: recall remedy request and return wording

A seventh juror wants the recall match and the claim joined. A purchase with a possible recall match should produce a recall remedy request, and a purchase still inside its return window should offer a return request. Where this amendment differs from requirements 2, 3 and 5, this amendment wins. Everything it does not mention (the sheet actions, `Copy`, `Email`, focus return, the file name and the alarm wording) is unchanged.

## Requirement 8: Recall number and remedy options in the recall data (app)

**User story:** As a buyer, I want the recall request to cite the recall number and ask for the remedy the notice offers.

### Acceptance criteria

8.1 THE SYSTEM SHALL keep the recall number of every mapped recall in `Recall.id`, read from `RecallNumber` (already the case), and SHALL keep the remedy options as `Recall.remedies`, the trimmed, non-empty, de-duplicated `RemedyOptions[].Option` strings in the order of the snapshot (for example `Repair`, `Refund`, `Replace`).

8.2 WHEN a raw row has no `RemedyOptions`, an empty list, or entries without an `Option`, THE SYSTEM SHALL map it to `remedies: []` and SHALL NOT skip the row for that reason.

8.3 THE SYSTEM SHALL type `Recall.remedies` as optional, so the recall list built before this change (without the field) still loads, and every function that reads it SHALL treat a missing value as no remedies. No test SHALL depend on `src/data/recalls.json` having the field, because the reviewer rebuilds that file with `bun run data:wraith` after the run.

## Requirement 9: Recall remedy request (app)

**User story:** As a buyer, I want the claim sheet to ask for the recall remedy when my purchase may be recalled, instead of a warranty repair.

### Acceptance criteria

9.1 THE SYSTEM SHALL export a pure function `claimMessage(values, context)` from `apps/warranty-wraith/src/claim.ts` that returns `{ kind, title, subject, text }`, where `kind` is `'return'`, `'recall'` or `'warranty'`. `claimNote` stays and is used for the `'warranty'` kind.

9.2 WHEN the purchase has a possible recall match that the user has not dismissed with `Not my model`, and the return window is closed, THE SYSTEM SHALL return `kind: 'recall'` with the title `Recall remedy request`, the subject `Recall remedy request: <item>`, and a text that names the item (with its model when present, where and when it was bought), cites the CPSC recall number and the recall title, gives the notice link, and asks for the remedy the notice states.

9.3 WHEN the recall has remedy options, THE SYSTEM SHALL name them in the notice's order and in plain words (`Refund` as `a refund`, `Repair` as `a repair`, `Replace` as `a replacement`, joined with commas and `or`). Options with other words SHALL be left out. WHEN none are left, or the field is missing, THE SYSTEM SHALL instead ask `Please tell me what remedy the recall offers.`

9.4 THE SYSTEM SHALL end the recall text with `I can provide my receipt.`, never say a receipt is attached, and never contain `undefined`, `null` or an empty label.

9.5 WHEN a purchase has no open recall match, THE SYSTEM SHALL keep the warranty claim of requirement 2 unchanged. WHEN the user dismisses the match with `Not my model`, THE SYSTEM SHALL use the warranty claim from then on.

9.6 THE SYSTEM SHALL use the match with the highest score when there is more than one. The sample purchase `Harkla sensory swing` (recall 27060) is the demo case.

## Requirement 10: Return wording while the return window is open (app)

**User story:** As a buyer, I want the sheet to offer a return request while I can still just return the thing.

### Acceptance criteria

10.1 WHILE the return window of the purchase has not closed, THE SYSTEM SHALL return `kind: 'return'` from `claimMessage`, whether or not the purchase has a recall match, with the title `Return it`, the subject `Return request: <item>`, and a text that reads `I would like to return my <item>, bought on <day> within the return window ending <day>.` (the model, the shop and the price are added as in `claimNote` when present), then `Please let me know how to send it back and how I will be refunded.` and `I can provide my receipt.`.

10.2 WHEN the return window has closed, THE SYSTEM SHALL use the recall request (requirement 9) when there is an open match, and the warranty claim otherwise.

10.3 THE SYSTEM SHALL write days as in requirement 2.3, without a `Date` object.

10.4 THE SYSTEM SHALL show the `Claim reminder` button under the conditions of requirement 3 (while the warranty has not lapsed). The sheet opened from it takes its title, text and `Email` subject from `claimMessage`, and keeps the actions `Copy`, `Email` and `Add to calendar` in that order.

## Requirement 11: The calendar file is still opt-in

### Acceptance criteria

11.1 THE SYSTEM SHALL download a file only when `Add to calendar` is pressed in the sheet, in all three kinds. Opening the sheet, `Copy` and `Email` SHALL download nothing.

11.2 THE SYSTEM SHALL keep the file of requirement 3.3 for all three kinds (the warranty lifespan, `Warranty claim: <item>`, the three alarms, the `claimNote` text).

## Requirement 12: Tests for the amendment

### Acceptance criteria

12.1 THE SYSTEM SHALL have `cpsc.test.ts` cases, from fixtures, for `remedies` present, absent, empty and with blank or repeated options, and for the recall number.

12.2 THE SYSTEM SHALL have `claim.test.ts` cases for the three kinds, the remedy wording, the missing-remedy line, and a recall list without `remedies`.

12.3 THE SYSTEM SHALL have `app.test.ts` cases for: the Harkla sample opening the recall request, a dismissed match going back to the warranty claim, an open return window opening `Return it`, and no download until `Add to calendar`.

12.4 THE SYSTEM SHALL update the e2e expectations in `apps/warranty-wraith/e2e` that the new wording changes, and add a case for the Harkla recall message. The agent cannot run Playwright, so the reviewer runs them.
