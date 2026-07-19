import node from "@astrojs/node";
import { defineConfig } from "astro/config";
import { loadEnv } from "vite";

const mode = process.env.NODE_ENV === "production" ? "production" : "development";
const fileEnvironment = loadEnv(mode, process.cwd(), "");
const environment = { ...fileEnvironment, ...process.env };
const configuredPort = Number(environment.CANVAS_PORT ?? 4321);

for (const name of [
  "CANVAS_GITHUB_TOKEN",
  "CANVAS_REPOSITORY",
  "CANVAS_CACHE_PATH",
  "CANVAS_STALE_AFTER_SECONDS",
]) {
  if (process.env[name] === undefined && fileEnvironment[name] !== undefined) {
    process.env[name] = fileEnvironment[name];
  }
}

if (!Number.isInteger(configuredPort) || configuredPort < 1 || configuredPort > 65535) {
  throw new Error("CANVAS_PORT must be an integer between 1 and 65535.");
}

export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  server: {
    host: environment.CANVAS_HOST ?? "127.0.0.1",
    port: configuredPort,
  },
  devToolbar: {
    enabled: false,
  },
});
