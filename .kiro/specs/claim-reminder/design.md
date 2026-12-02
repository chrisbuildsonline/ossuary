# Design: claim-reminder

## Overview

One generic option in core, one pure function and one button in Warranty Wraith. No new dependency.

```
packages/ossuary-core/src/ics/export-ics.ts   describe option
apps/warranty-wraith/src/claim.ts             claimNote
apps/warranty-wraith/src/app.ts               Claim reminder button and download
apps/warranty-wraith/e2e/demo.spec.ts         claim step
docs/DEMO.md, Devpost write-up                description of the feature
```

## Components and interfaces

- **`exportIcs`**: `opts` gains `describe?: (entry: IcsEntry, lifespan: LifespanEvaluation) => string | undefined`. After the event is built, the writer calls it once per lifespan. A non-empty result becomes `DESCRIPTION:<escaped text>`, written through the existing folding code. Escaping covers backslash, semicolon, comma and newline (`\n`). Otherwise nothing is added, so the output stays byte-identical.
- **`claimNote(values: Item, warrantyEnds: string): string`**: builds lines and joins them with `\n`. Optional lines (model, price, retailer) are added only when the value is non-empty. The note has no `The fault: ` line. It ends with `Please let me know how to get it repaired or replaced.` and then `I can provide my receipt.`. A private `formatDay('YYYY-MM-DD')` splits the string and looks up the month name in a fixed English list. It does not use `Date`.
- **Claim button**: rendered in the detail only when the warranty lifespan's stage is not the dead stage. On click, the app builds a copy of the spec that keeps only the warranty lifespan, relabels its stages so the core writes claim wording (each alarm `DESCRIPTION` is `Warranty claim: <item>: N days left to claim`, N = 90, 30, 7), and builds one entry whose title field is `Warranty claim: <item>`. It calls `exportIcs` with `describe: () => claimNote(originalValues, expiresAt)`, then `downloadText('warranty-wraith-claim.ics', ics, 'text/calendar')`, then shows the toast `Claim reminder saved`. Stage alarms come from the core as they do for `Add to calendar`; the core ICS export is unchanged, only the stage labels in the app's spec copy differ.

## Data models

No new stored data. `claimNote` reads the existing purchase fields (name, model, price, store, bought on) and the warranty expiry day from the engine.

## Error handling

`claimNote` never throws on missing fields. A date that is not `YYYY-MM-DD` is written as given. If `exportIcs` skips the entry, the app shows no success toast.

## Testing strategy

- Core: a unit test passes `describe` with commas, semicolons, a newline and a long line, and reads `DESCRIPTION` back with ical.js. A second test shows output without `describe`, and with a callback that returns `''` or `undefined`, is equal to the output today.
- `claim.test.ts`: all fields present, optional fields missing, a day with no zero padding (`2026-11-05` gives `5 November 2026`), and no `undefined` in the text.
- `app.test.ts`: the button is shown while the warranty runs, hidden when it has lapsed, and the downloaded file has one event, the summary, three alarms with the claim wording and the description.
- Demo e2e: opens a purchase, clicks `Claim reminder`, reads the download and checks the description.

## Decisions and alternatives

- **A `describe` callback** rather than a `description` field in the spec, so the core stays free of wording and the text can use the whole item.
- **Title field override** for the summary, rather than a second core option, so the core API grows by one option only.
- **A fixed month list** rather than `Intl` or `Date`, so the day cannot shift with the time zone.


## Amendment: claim sheet, receipt wording, done label

A sixth juror found that the best moment of Warranty Wraith, the written claim, never shows on screen. The `Claim reminder` button used to download a file at once, so the message was only inside a calendar event. It now opens a sheet that shows the message. Where this section differs from the text above, this section wins: the click on `Claim reminder` no longer downloads. The download code moves behind the sheet's `Add to calendar` action, unchanged.

```
packages/ossuary-core/src/schema/bone-spec.ts        copy.doneLabel
packages/ossuary-core/bone-spec.schema.json          doneLabel in the exported JSON Schema
packages/ossuary-core/src/ui/elements/oss-sheet.ts   showText, say, selectText, oss-sheet-action
apps/warranty-wraith/src/claim.ts                    receipt line
apps/warranty-wraith/src/app.ts                      claim sheet wiring, doneLabel
apps/{pantry-reaper,warranty-wraith,library-lich}/bone.json   copy.doneLabel
tools/bone-forge/template/src/app.ts                 reads copy.doneLabel; copied to apps/library-lich/src/app.ts
```

### Components and interfaces

- **`OssSheet.showText({ title, text, actions })`**: `actions` is `{ id: string; label: string; icon?: GlyphName; href?: string; primary?: boolean }[]`. It builds the same `dialog.side` as `show()`: grabber, head with an `h2` and the `Close` icon button, a scroll area, and a foot. The scroll area holds a `p.text` (`white-space: pre-wrap`, `font: var(--t-body)`, `user-select: text`, `tabindex="-1"`, `aria-label` = title) and a `p.status` (`role="status"`, empty at first, `font: var(--t-caption)`). Each foot action without `href` is an `oss-button` (`primary` gives the primary pill, others `ghost`) that emits `oss-sheet-action { id }`. An action with `href` is an `<a class="link-button">` styled in the sheet's own CSS with tokens only (44px tall, ghost look), so a `mailto:` is a real link a screen reader announces as a link. The foot wraps on a narrow screen. Focus starts on the first action. It reuses `openModal`, so the focus trap, Escape and focus return to the opener come from the code the other sheets already use. `Close` and Escape call `cancel()`, which emits `oss-cancel`.
- **`say(message)`** sets the status line text. **`selectText()`** selects the text node's contents with `getSelection().selectAllChildren`, and focuses the text so the selection shows. Both do nothing when no text sheet is open.
- **Clipboard** is app glue, not core: `navigator.clipboard?.writeText(note)` in a try block. On success `say('Copied')`. If the API is missing, rejects, or throws, `selectText()` and `say('Select the text and copy it')`. `deps` gets no new member; tests stub `navigator.clipboard`.
- **Email**: `mailto:?subject=${encodeURIComponent('Warranty claim: ' + item)}&body=${encodeURIComponent(note)}`. The `to` part is empty because the app does not know the shop's address.
- **Returning focus**: `openModal` focuses the opener on close. If the detail re-renders while the sheet is open and the opener is gone, the app's `oss-cancel` listener focuses the live `Claim reminder` button.
- **`claimNote`**: the last line is `I can provide my receipt.`. The model words are already left out for an empty or missing model, which a test now pins down.
- **`copy.doneLabel`**: `text.optional()` in `copySchema` and the same three constraints (1 to 80) in `bone-spec.schema.json`. The core never reads it. Each app and the template do `boneSpec.copy?.doneLabel ?? '<today's label>'`. The template's default is `Done`, Pantry's `Used it`, Wraith's `Done with it`. The bone specs then set the three wanted labels. The template's `app.ts` is copied byte for byte to `apps/library-lich/src/app.ts`, so Library Lich reads `Returned` from its own spec.

### Error handling

A clipboard that is blocked is not an error screen: the text is selected and the status line tells the person what to do. The sheet never closes by itself. If `exportIcs` skips the entry, no toast and no download, as before.

### Testing strategy

- Core `oss-sheet` tests (happy-dom, next to `sheet-trace.test.ts`): `showText` heading, text with line breaks kept, one control per action in order, `oss-sheet-action` carries the id and the sheet stays open, an `href` action is an `<a>` with the href, `say` fills a `role="status"` line, `selectText` selects, Escape and `Close` close, emit `oss-cancel` and return focus to the opener.
- Core schema test: `copy.doneLabel` accepted, 81 characters rejected with `copy.doneLabel: Must be at most 80 characters.`, JSON Schema test still equal to the generated file.
- `claim.test.ts`: the receipt line, no `attached`, no model words without a model.
- `app.test.ts` (Warranty Wraith): the click opens the sheet and downloads nothing; the sheet shows the message; `Copy` writes the message and says `Copied`; a rejecting clipboard selects the text; the `mailto:` href decodes to the subject and the message; `Add to calendar` downloads the file and toasts; Escape and `Close` return focus to the button; the primary pill reads `Returned`.
- Template and Library Lich: the template test reads a spec with `copy.doneLabel`; Library Lich's pill reads `Returned`; the two `app.ts` files are identical (the existing check).
- e2e (listed, not run by the agent): Wraith `warranty-wraith.spec.ts` and `demo.spec.ts` use `Returned` for the pill; a new case opens the claim sheet, reads the message, checks the `mailto:` href, clicks `Copy` and `Add to calendar`, and closes with Escape; Library Lich's e2e uses `Returned`.

### Decisions and alternatives

- **A generic `showText` on `oss-sheet`** rather than a new element or a Wraith-only dialog: the requirement says to use the core sheet, the focus trap and sheet looks are then shared, and the core still has no wording.
- **Clipboard in the app**, not core: permission and fallback wording belong with the app that asks for them; the core only offers `say` and `selectText`.
- **`href` actions as real links**: a `mailto:` must be a link for keyboard and screen reader users and for mail handlers; `oss-button` wraps a native `<button>` and has no `href`, and changing it would reach every screen.
- **`copy.doneLabel`** rather than a new `actions.done` block: `copy` already holds the add label, and the design doc's `actions.done.label` is not in the schema yet. One optional string is the smallest change.
- **Warranty Wraith's done label is the single word `Returned`**, not `Returned or replaced`. On a 390 px phone the long label was shortened to its first word, so the visible text no longer matched the accessible name and axe flagged the button (`label-content-name-mismatch`); at 900 px the long label pushed the top bar 30 px past the screen. One word fits both widths and keeps the visible text equal to the name. It still covers a return and a replacement under warranty.



## Amendment: recall remedy request and return wording

A seventh juror found that the recall match and the claim were two separate things. The claim sheet now chooses its message from the purchase: a return request while the return window is open, a recall remedy request when there is an open recall match, and the warranty claim otherwise. Where this section differs from the text above, this section wins.

```
apps/warranty-wraith/src/data/cpsc.ts        Recall.remedies (optional), mapper keeps RemedyOptions[].Option
apps/warranty-wraith/src/claim.ts            claimMessage -> { kind, title, subject, text }
apps/warranty-wraith/src/app.ts              the Claim reminder click uses claimMessage
apps/warranty-wraith/e2e/                    claim-sheet.spec.ts and others, a Harkla case
```

### Components and interfaces

- **`Recall`** gains `remedies?: string[]`. The recall number is `Recall.id` already (`RecallNumber`), so no second field is added for it. The mapper's zod row gains `RemedyOptions: z.array(z.object({ Option: z.string().nullish() })).nullish()`. A row without it, or with a malformed list, still maps (the field is `nullish`; the list items are read leniently), with `remedies: []`. The type stays optional because `src/data/recalls.json` is only rebuilt by the reviewer, and every reader uses `recall.remedies ?? []`.
- **`claimMessage(values, ctx)`**: `ctx` is `{ warrantyEnds: string; returnEnds?: string; returnOpen: boolean; recall?: Recall }`. It is pure and has no clock: the app decides `returnOpen` from the engine's stage of the `return_window` lifespan (not the dead tone). The choice is: `returnOpen` and `returnEnds` give `return`; else a `recall` gives `recall`; else `warranty` with `claimNote`.
  - `return`: title `Return it`, subject `Return request: <item>`, text lines `Hello,`, blank, `I would like to return my <item>[ (model <m>)], bought [at <shop> ]on <day>[ for $<p>] within the return window ending <day>.`, blank, `Please let me know how to send it back and how I will be refunded.`, `I can provide my receipt.`.
  - `recall`: title `Recall remedy request`, subject `Recall remedy request: <item>`, text lines `Hello,`, blank, `My <item>[ (model <m>)], bought [at <shop> ]on <day>[ for $<p>], may be covered by CPSC recall <id>: <recall title>`, `Notice: <url>`, blank, then either `Please provide the remedy the notice states: a refund, a repair or a replacement.` or, with no usable remedy, `Please tell me what remedy the recall offers.`, then `I can provide my receipt.`.
  - Remedy words: `refund`, `repair`, `replace` (case-insensitive) become `a refund`, `a repair`, `a replacement`; other options are left out; duplicates are dropped; the join is `a, b or c`.
  - The shared "item, model, where, when, price" phrase is one private helper that `claimNote` uses too, so its output does not change (its tests stay as they are).
- **Click handler**: `matches.get(entry.id)?.[0]?.recall` is the top open match (`openMatches` already drops dismissed ids and sorts by score). `returnOpen` is `lifespans.find(id === 'return_window')` with a tone other than `dead`. The sheet is opened with the message's title and text, and the `mailto:` subject is the message's subject. `claimOpen` keeps holding the warranty note for the calendar file, so the file does not change with the kind.

### Error handling

A recall list without `remedies` (the file built before this change) asks what remedy the recall offers. A recall row with no `RemedyOptions` is not skipped. If there is no `return_window` lifespan in the spec, the return wording never shows.

### Testing strategy

- `cpsc.test.ts`: fixture rows with `RemedyOptions` of `Repair`, `Refund`, `Replace`, with blank and repeated entries, with `[]`, with `null`, and with none, plus the recall number in `id`. No test reads `recalls.json` for the new field.
- `claim.test.ts`: `claimMessage` for the three kinds, whole-text expectations, remedy joins for one, two and three options, unknown options only, and a recall object without `remedies`; no `undefined` or `attached` in any text; return wins over recall.
- `app.test.ts`: a purchase built to match a recall passed in `deps.recalls` (a fixture, not the bundled file) opens the recall request; `Not my model` brings the warranty claim back; an open return window opens `Return it`; opening the sheet, `Copy` and `Email` download nothing, and `Add to calendar` downloads the same file as before.
- e2e (listed, not run by the agent): the demo's Harkla swing opens a sheet titled `Recall remedy request` whose text holds `27060` and the notice link; the other claim-sheet cases use a purchase whose return window is closed, or expect `Return it` where the window is open.

### Decisions and alternatives

- **Remedies on the recall record** rather than looked up at click time: the data stays offline and the app reads it with no new code path.
- **`remedies` optional in the type, always written by the mapper**: the old `recalls.json` stays valid until the reviewer rebuilds it.
- **No second field for the recall number**: `id` already is `RecallNumber`, pinned by the existing mapper test.
- **Return wording wins over a recall** while the window is open: a return is the quickest remedy and needs no notice; once it closes, the recall is the better ask than a warranty repair.
- **The calendar file stays the warranty claim reminder** in every kind. Its deadline is the end of the warranty, so its text stays the warranty note. This keeps requirement 3.3 and its tests as they are.
