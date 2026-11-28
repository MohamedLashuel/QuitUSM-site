import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "jsdom", include: ["claude_tests/**/*.test.ts"] },
});
