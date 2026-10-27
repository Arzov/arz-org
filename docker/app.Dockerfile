FROM node:24.22.0-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json tsconfig.json ./
COPY apps ./apps
COPY packages ./packages
RUN pnpm build && pnpm prune --prod

FROM node:24.22.0-bookworm-slim AS production
ENV NODE_ENV=production
WORKDIR /app
# git maintains the central organization repository checkout under /data/orgs.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git && rm -rf /var/lib/apt/lists/* && mkdir /data && chown node:node /data
# Agent CLIs (pinned) run the CEO and its Worker subagent. Logins live in the agent-home and claude-home
# volumes, never in the image; auto-updates stay off because the root filesystem is read-only.
ARG TARGETARCH
ARG GH_VERSION=2.102.0
ENV CLAUDE_CONFIG_DIR=/home/node/.claude DISABLE_AUTOUPDATER=1 OPENCODE_DISABLE_AUTOUPDATE=1 GH_NO_UPDATE_NOTIFIER=1
RUN npm install -g @anthropic-ai/claude-code@2.1.296 @openai/codex@0.162.1 opencode-ai@1.19.0 && npm cache clean --force
# GitHub CLI from the official release, verified against its published checksums.
RUN arch="${TARGETARCH:-$(dpkg --print-architecture)}" && cd /tmp \
  && curl -fsSLO "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_linux_${arch}.tar.gz" \
  && curl -fsSLO "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_checksums.txt" \
  && grep " gh_${GH_VERSION}_linux_${arch}.tar.gz\$" "gh_${GH_VERSION}_checksums.txt" | sha256sum -c - \
  && tar -xzf "gh_${GH_VERSION}_linux_${arch}.tar.gz" && install -m 0755 "gh_${GH_VERSION}_linux_${arch}/bin/gh" /usr/local/bin/gh \
  && rm -rf /tmp/gh_* && mkdir -p /home/node/.claude && chown -R node:node /home/node
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/apps ./apps
COPY --from=build --chown=node:node /app/packages ./packages
COPY --chown=node:node config ./config
COPY --chown=node:node organization ./organization
COPY --chown=node:node projects ./projects
COPY --chown=node:node agents ./agents
COPY --chown=node:node skills ./skills
# Codex discovers the Worker role from the project's .codex/agents directory.
COPY --chown=node:node .codex/agents/worker.toml ./.codex/agents/worker.toml
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "apps/api/src/main.ts"]
