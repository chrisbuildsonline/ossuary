---
inclusion: always
---

# Structure

pnpm workspaces monorepo.

```
packages/ossuary-core/   schema (zod), lifespan engine, store, UI primitives, theme tokens
  src/ui/effects/        effects ported from Magic UI (MIT) to plain TypeScript and CSS
apps/pantry-reaper/      bone spec + USDA FoodKeeper mapping data
apps/warranty-wraith/    bone spec + recall data snapshot
apps/library-lich/       bone spec + sample loans, scaffolded by bone-forge
apps/launcher/           landing page, summon.html (raise a new app), summoned.html (runs the summoned spec)
tools/bone-forge/        MCP server that validates, previews and scaffolds an app from a bone spec
scripts/                 hooks and tooling; boundary-rules.ts holds the core boundary rules
design/DESIGN.md         UI design system
.kiro/                   steering, specs, hooks, agents (bone-builder), MCP settings
```

## Boundaries

- `ossuary-core` has no domain knowledge and no dependency on any app or tool.
- Apps depend on `ossuary-core`. They never depend on each other.
- An app is its bone spec plus thin domain data and glue. Shared behavior moves into core, expressed generically.
- `bone-forge` generates apps with the same layout as the existing ones. bone-forge scaffolded Library Lich from its `bone.json`; its `src/app.ts` is kept identical to the template's (each template change is copied over), its `bone.json` gained an end word ("Due"), and the bone-builder agent added one test, `src/end-word.test.ts`.
- `scripts/boundary-rules.ts` is a pure function (files in, problems out). `hook:boundary` and the summon page both use it, so keep it free of file system, clock and DOM.
- Effects use design tokens only. With reduced motion they show the end state and move nothing.
- The `bone-builder` agent may write to `apps/`, `packages/`, `tools/`, `design/`, `.kiro/specs/` and `docs/REMIX.md`. It may not edit steering, hooks, agents, `scripts/`, configs or `package.json`. It runs exactly five commands: `bun run test`, `bun run test:one`, `bun run typecheck`, `bun run hook:boundary` and `bun run hook:spec`.

## Conventions

- Tests live next to the code they cover. Playwright end-to-end tests live in each app, including the launcher.
- Engine tests are property-based (fast-check) with fixed time inputs.
- Keep modules small and single-purpose.
