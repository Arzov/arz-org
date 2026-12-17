FROM node:24.22.0-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json tsconfig.json ./
# The web app is built and served by the front service (docker/app.Dockerfile).
COPY apps/api ./apps/api
# The single-file foreground runner served by the API. Built here because workspace build output is not
# part of the Docker context.
COPY apps/local-runner ./apps/local-runner
COPY packages ./packages
RUN pnpm exec vite build --config apps/local-runner/vite.config.ts
RUN pnpm prune --prod

FROM node:24.22.0-bookworm-slim AS production
ENV NODE_ENV=production
WORKDIR /app
# git maintains the central organization repository checkout under /data/orgs.
# bubblewrap gives each agent run a private view of the filesystem (see the isolation self-test at startup).
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git bubblewrap && rm -rf /var/lib/apt/lists/* && mkdir /data /workspaces && chown node:node /data /workspaces
# Agent CLIs (pinned) run the CEO and its Worker subagent. Each person's logins live in their own home in the
# agent-home volume, never in the image; auto-updates stay off because the root filesystem is read-only.
ARG TARGETARCH
ARG GH_VERSION=2.102.0
ENV DISABLE_AUTOUPDATER=1 OPENCODE_DISABLE_AUTOUPDATE=1 GH_NO_UPDATE_NOTIFIER=1
RUN npm install -g @anthropic-ai/claude-code@2.1.348 @openai/codex@0.162.1 @opencode/cli@2.5.1 && npm cache clean --force
# GitHub CLI from the official release, verified against its published checksums.
RUN arch="${TARGETARCH:-$(dpkg --print-architecture)}" && cd /tmp \
  && curl -fsSLO "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_linux_${arch}.tar.gz" \
  && curl -fsSLO "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_checksums.txt" \
  && grep " gh_${GH_VERSION}_linux_${arch}.tar.gz\$" "gh_${GH_VERSION}_checksums.txt" | sha256sum -c - \
  && tar -xzf "gh_${GH_VERSION}_linux_${arch}.tar.gz" && install -m 0755 "gh_${GH_VERSION}_linux_${arch}/bin/gh" /usr/local/bin/gh \
  && rm -rf /tmp/gh_* && mkdir -p /home/node/users && chown -R node:node /home/node
# Google Cloud CLI from the official archive, verified against its checksum. The arm64 archive ships no Python, so the image carries one
# for both. Update checks and telemetry stay off: the root filesystem is read-only and each person's sign-in lives in their own home.
ARG GCLOUD_VERSION=542.0.0
ENV CLOUDSDK_PYTHON=/usr/bin/python3 CLOUDSDK_COMPONENT_MANAGER_DISABLE_UPDATE_CHECK=true CLOUDSDK_CORE_DISABLE_USAGE_REPORTING=true
RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/* \
  && arch="${TARGETARCH:-$(dpkg --print-architecture)}" && cd /tmp \
  && case "$arch" in \
    amd64) gc_arch=x86_64; gc_sha=00ec6884f6eaae8f638998dca4905798f8871e6e2e58683a184880948cacc11a ;; \
    arm64) gc_arch=arm; gc_sha=7c8dde414d73124ae306ca802fd8653e72a529d3713d028ac28ca7ca1a35a7a4 ;; \
    *) echo "unsupported architecture $arch" >&2; exit 1 ;; esac \
  && curl -fsSLo gcloud.tgz "https://dl.google.com/dl/cloudsdk/channels/rapid/downloads/google-cloud-cli-${GCLOUD_VERSION}-linux-${gc_arch}.tar.gz" && echo "${gc_sha}  gcloud.tgz" | sha256sum -c - \
  && tar -xzf gcloud.tgz -C /opt && rm -f gcloud.tgz && rm -rf /opt/google-cloud-sdk/platform/bundledpythonunix \
  && ln -s /opt/google-cloud-sdk/bin/gcloud /usr/local/bin/gcloud
# Publishing: ngrok from the vendor's signed apt repository (no checksum is published for its archives), and Cloudflare Tunnel (on the person's own domain). Pinned and verified against the published checksums.
ARG CLOUDFLARED_VERSION=2026.10.5
RUN arch="${TARGETARCH:-$(dpkg --print-architecture)}" && cd /tmp \
  && case "$arch" in \
    amd64) cf_sha=e1bc0cf084fd9e590554fe769a86b1db46701c3f847a43d902f7b974a4e16298 ;; \
    arm64) cf_sha=72e0d05a67e09da87cf495e409a28c3cc5994dd23fc66a982eebea6a55923b7d ;; \
    *) echo "unsupported architecture $arch" >&2; exit 1 ;; esac \
  && curl -fsSLo cloudflared "https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSION}/cloudflared-linux-${arch}" && echo "${cf_sha}  cloudflared" | sha256sum -c - \
  && install -m 0755 cloudflared /usr/local/bin/cloudflared && rm -f /tmp/cloudflared
RUN curl -fsSL https://ngrok-agent.s3.amazonaws.com/ngrok.asc -o /etc/apt/trusted.gpg.d/ngrok.asc \
  && echo "deb https://ngrok-agent.s3.amazonaws.com bookworm main" > /etc/apt/sources.list.d/ngrok.list \
  && apt-get update && apt-get install -y --no-install-recommends ngrok && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/apps ./apps
COPY --from=build --chown=node:node /app/packages ./packages
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "apps/api/src/main.ts"]
