---
inclusion: always
---

# Product

Ossuary is an entry for Kiroween 2026, category **Skeleton Crew**: a reusable skeleton code template, proven by three distinct apps built on it.

**Pitch:** One skeleton for anything that expires. Describe a lifespan in one JSON spec (a "bone spec") and get a local-first countdown app.

## Components

- **ossuary-core**: the skeleton. Bone spec schema, lifespan engine, local store, UI primitives, effects, theme tokens. No domain knowledge.
- **Pantry Reaper**: food expiry. Uses a USDA FoodKeeper shelf-life mapping to suggest shelf life per item and storage method.
- **Warranty Wraith**: product warranties and return windows. Uses a recall data snapshot.
- **Library Lich**: library loans (on loan, due soon, due today, overdue). bone-forge scaffolded it from its `bone.json`; its `src/app.ts` is kept identical to the template's (each template change is copied over), its `bone.json` gained an end word ("Due"), and the bone-builder agent added one test, `src/end-word.test.ts`.
- **Launcher** (`apps/launcher`): the landing page, with one card per app and "Raise a new app".
- **Summon** (`summon.html`): a form builds a bone spec in the browser. Three checks run: `parseBoneSpec`, the core boundary rules over the core's source, and the engine on a first item. The bone-forge template app then runs that spec on `summoned.html`, with its own offline worker scoped to that page.
- **bone-forge**: a small MCP server that validates a spec, previews a countdown and scaffolds a new app from a bone spec.
- **bone-builder**: a custom Kiro agent that builds spec tasks test first.

## Principles

- Every app is defined by its bone spec plus thin domain data. If an app needs more, the core is missing something.
- Local-first: no accounts, no network needed after the page loads.
- Calendar export (ICS) turns any countdown into a reminder.
- The apps must stay genuinely different. They prove the skeleton is reusable, not a food app with new skins.
- Decay is visible and never relies on colour alone: each stage pairs colour with a word and a glyph.

## Rules

- The core must never contain app-specific domain words (food, warranty, and similar).
- License: MIT.
