/**
 * Unit tests (Vitest). Run with `npm test` (once) or `npm run test:watch`.
 *
 * Tests live next to the code they cover as `*.test.ts`. They target the pure
 * logic (order maths, drawing geometry, the drawings store), so they run in
 * plain Node with no browser.
 */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same alias as tsconfig.json: "@/x" -> "src/x".
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
