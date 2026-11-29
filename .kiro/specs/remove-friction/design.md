# Design: remove-friction

## Overview

Two generic changes in core (`oss-note` error tone, `oss-import` error note) and four in Warranty Wraith. No new dependency.

```
packages/ossuary-core/src/ui/elements/oss-note.ts     tone="error"
packages/ossuary-core/src/ui/elements/oss-import.ts   inline error note, Try again
apps/warranty-wraith/bone.json                        retailer optional
apps/warranty-wraith/src/claim.ts                     note lines, claim alarm wording
apps/warranty-wraith/src/app.ts                       recall load, error notes, caption
apps/warranty-wraith/src/match.ts                     plural stem
apps/warranty-wraith/e2e/                             import error, snapshot date
```

## Components and interfaces

- **`bone.json`**: the `retailer` field loses `"required": true`. The engine and schema do not change. The detail meta line and `claimNote` skip an empty retailer.
- **`claimNote`**: the `The fault: ` line is removed. The lines `Please let me know how to get it repaired or replaced.` and `My receipt is attached.` close the text, in that order.
- **Claim alarms**: the warranty-only spec copy that the app builds for the claim file also relabels its stages (for example "90 days left to claim"), so the core writes `Warranty claim: <item>: N days left to claim` as each alarm `DESCRIPTION`. `exportIcs` does not change.
- **`oss-note`**: `tone="error"` sets `role="alert"` (the other tones keep `role="status"`) and shows an alert glyph. Layout and the `oss-action` event stay as they are.
- **`oss-import`**: one error state holds the message. When set, the dialog body renders an `oss-note tone="error"` with the action "Try again", above the step content, so it shows on every step and at both widths. A failed read, a parse failure and a failed import all set it. On `oss-action`, the dialog clears the input and the error. For Upload file it also calls the file input's `click()`.
- **Recall load**: `app.ts` calls `import('./data/cpsc-recalls.json')`. On success the list is kept and purchases are matched. On failure the home view shows `oss-note tone="error"` with "Recall notices could not be loaded, so purchases are not checked for recalls." and "Try again". That action runs the import again and re-matches. Vite emits the list as a chunk, which the service worker plugin precaches.
- **Restore failure**: the Backup screen keeps the reason from the failed restore and renders `oss-note tone="error"` with the action "Choose another file", which opens the file picker. No toast is shown.
- **Snapshot caption**: the home hero reads `retrievedOn` of the source with id `cpsc_recalls` from the spec and formats it with the fixed month list used by `claimNote`. The caption is "Checked against the US CPSC recall list of 17 November 2026." and is not rendered while the recall load has failed.
- **Plural stem**: `match.ts` applies `stem(token)` after normalisation and the stop-word step, to item tokens and recall tokens alike. Rules, in order: length > 4 and ends in "ies" gives "y"; ends in "sses", "xes", "ches" or "shes" drops "es"; length > 3 and ends in "s" with the previous letter not "s", "u" or "i" drops "s".

## Data models

No new stored data. `retailer` may be absent or empty in stored purchases, in CSV rows and in backups.

## Error handling

- Errors in `oss-import` and on the Backup screen are shown inline as `role="alert"` notes and never only as a toast.
- A failed recall load leaves purchases usable. Only the recall check and the caption are off until a retry works.

## Testing strategy

- `spec.test.ts`: `retailer` has no `required` flag, and a purchase without it evaluates.
- `claim.test.ts`: no `The fault: `, the closing line before `My receipt is attached.`, no retailer words when it is empty.
- `app.test.ts`: save, import and backup without a retailer; the meta line; claim alarm descriptions for 90, 30 and 7; recall load failure note and retry; restore failure note with no toast; caption text, read from the spec and hidden on failure.
- `match.test.ts`: "heaters" with "heater", "batteries" with "battery", "boxes", "watches", "dishes", "glasses" stems, and that "bus", "virus" and "analysis" keep their ending.
- `oss-note.test.ts`: `tone="error"` gives `role="alert"` and a glyph, other tones keep `role="status"`, the action fires `oss-action`.
- `oss-import.test.ts`: an unreadable file and a failed import show the error note on each step, and "Try again" clears the input and opens the picker for Upload file.
- e2e in `apps/warranty-wraith/e2e`: the import error at 390 px and 1280 px, and the snapshot date caption.

## Decisions and alternatives

- **Error tone on `oss-note`** rather than a new element, so the layout and the action event are reused.
- **Dynamic import** for the recall list so a failed load can be shown and retried, while the chunk is still precached.
- **Source date from `bone.json`** rather than a constant in code, so a new snapshot needs one edit.
- **Stem rules in the matcher** rather than a stemming library, to keep dependencies minimal.
