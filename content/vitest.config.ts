import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "content",
    include: ["test/**/*.test.ts"],
    // javac and the JVM start slowly, and the built decks are big.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
