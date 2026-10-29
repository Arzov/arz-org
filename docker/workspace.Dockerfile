# The workspace: where worktrees are built and tested. Nothing of any stack is preinstalled; agents install what each
# repository needs, without root, through pixi (conda-forge). Only the installer and the sandbox live in the image.
FROM node:24.22.0-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates curl && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile && pnpm prune --prod
COPY packages ./packages
# pixi, pinned and verified against the release's published checksum.
ARG TARGETARCH
ARG PIXI_VERSION=0.83.0
RUN arch="${TARGETARCH:-$(dpkg --print-architecture)}" && case "$arch" in \
    amd64) target=x86_64; sum=064f371e692aaa3400ac581c89da2843c91437f20c2d9155395a5d0037f33551 ;; \
    arm64) target=aarch64; sum=d08403d8f048626ec93ba7b7c56e3b747a5f3a95c4e6e0c815ceb264f5f0b9ce ;; \
    *) echo "unsupported architecture $arch" >&2; exit 1 ;; esac \
  && curl -fsSLo pixi.tar.gz "https://github.com/prefix-dev/pixi/releases/download/v${PIXI_VERSION}/pixi-${target}-unknown-linux-musl.tar.gz" \
  && echo "${sum}  pixi.tar.gz" | sha256sum -c - && mkdir /pixi && tar -xzf pixi.tar.gz -C /pixi && install -m 0755 /pixi/pixi /app/pixi-bin

FROM node:24.22.0-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
# bubblewrap gives each environment its own view (only its worktree and folder); pasta (passt) its own private network
# with internet, so its services and commands see each other and nothing else does.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates bubblewrap passt && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /workspaces /tools /run/arzov-workspace /opt/workspace/bin && chown node:node /workspaces /tools /run/arzov-workspace
COPY --from=build /app/pixi-bin /opt/workspace/bin/pixi
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/packages ./packages
USER node
CMD ["node", "--import", "tsx", "packages/workspace/src/main.ts"]
