FROM node:24.5.0-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS build
COPY astro.config.mjs tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:24.5.0-alpine AS runtime
ENV NODE_ENV=production \
    CANVAS_HOST=0.0.0.0 \
    CANVAS_PORT=4321 \
    CANVAS_CACHE_PATH=/data/snapshot.json
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && \
    mkdir -p /data && \
    chown -R node:node /app /data
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 4321
CMD ["npm", "run", "start"]
