# Ossuary in a clean Linux box. Two targets share one install from the lockfile:
#
#   docker build -t ossuary . && docker run --rm -p 4180:4180 ossuary
#       the default (last) target: builds dist/ and serves the launcher and the three apps on 0.0.0.0:$PORT
#   docker build --target test -t ossuary-gate . && docker run --rm --ipc=host ossuary-gate
#       runs every check the repo has
#
# The Playwright image brings Node and the Chromium build that @playwright/test expects
# (keep its tag equal to the installed Playwright version; scripts/dockerfile.test.ts checks it).
# bun is copied in from its own image.
FROM oven/bun:1.4.2 AS bun

FROM mcr.microsoft.com/playwright:v1.65.1-noble AS deps
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s /usr/local/bin/bun /usr/local/bin/bunx
WORKDIR /app
ENV CI=1
COPY . .
RUN bunx pnpm@10.34.9 install --frozen-lockfile

# The gate: one run, in the same order as the local gate. Stops at the first red step.
FROM deps AS test
CMD ["sh", "-c", "bun run test && bun run typecheck && bun run hook:boundary && bun run hook:spec && bun run e2e"]

FROM deps AS build
RUN bun run build

# Serve: only bun, the built dist/ and the static server script (node built-ins, no dependencies).
FROM oven/bun:1.4.2 AS serve
WORKDIR /app
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/scripts/preview-dist.ts ./scripts/preview-dist.ts
COPY --from=build /app/dist ./dist
ENV PORT=4180
EXPOSE 4180
CMD ["bun", "run", "preview"]
