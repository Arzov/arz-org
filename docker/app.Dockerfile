# The front: the built web app as static files, and a proxy that passes /api to the api service. It holds no data or secrets.
FROM node:24.22.0-bookworm-slim AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.base.json tsconfig.json ./
COPY apps/web ./apps/web
COPY packages ./packages
# The front builds only the web app; the API image carries the foreground runner bundle.
RUN pnpm exec vite build --config apps/web/vite.config.ts

FROM nginxinc/nginx-unprivileged:1.29.3-alpine AS production
COPY docker/app/nginx.conf /etc/nginx/nginx.conf
COPY docker/app/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
