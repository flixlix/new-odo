FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN corepack enable

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY apps/generation-service ./apps/generation-service
RUN pnpm install --frozen-lockfile --filter @odo-bike/generation-service...

FROM deps AS build
RUN pnpm --filter @odo-bike/domain build \
  && pnpm --filter @odo-bike/api build \
  && pnpm --filter @odo-bike/generation-service build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8787
RUN corepack enable
COPY --from=build /app /app
EXPOSE 8787
CMD ["pnpm", "--filter", "@odo-bike/generation-service", "start"]
