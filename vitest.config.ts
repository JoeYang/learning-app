import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // `npm test` runs four test files at a time (`--maxWorkers=4` in package.json; set here, it
    // would count for each project apart). Some files start Chromium (checkItem) or javac, and
    // with one worker per core a run took twice the memory for 5 seconds less.
    projects: ["packages/*", "tools", "content"],
  },
});
