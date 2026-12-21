import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Runs against the real Supabase project in .env.local. Creates throwaway
// users and deletes them at the end.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
    setupFiles: ["tests/integration/setup.ts"],
  },
});
