import { defineConfig } from "vitest/config";

const localServer = {
  host: "127.0.0.1",
  port: 8080,
  strictPort: true,
};

export default defineConfig({
  base: "./",
  server: localServer,
  preview: localServer,
  test: {
    include: ["src/**/*.spec.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/hamster.ts", "**/*.spec.ts"],
    },
  },
});
