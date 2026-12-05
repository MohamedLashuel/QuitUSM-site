import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Worker tests run in Node (see claude_tests/worker), where this runtime-only module doesn't exist
  resolve: { alias: { "cloudflare:email": fileURLToPath(new URL("claude_tests/stubs/cloudflareEmail.ts", import.meta.url)) } },
  test: { environment: "jsdom", include: ["claude_tests/**/*.test.ts"] },
});
