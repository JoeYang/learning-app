import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "tools",
    include: ["src/**/*.test.ts", "spike/src/**/*.test.ts"],
    // Makes a child process or a network call from our code fail the test.
    setupFiles: ["./vitest.setup.ts"],
  },
});
