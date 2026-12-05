import eslint from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores([
    "**/dist/",
    "**/build/",
    "coverage/",
    "playwright-report/",
    "blob-report/",
    "test-results/",
    ".lavish/",
    ".playwright-mcp/",
    ".claude/worktrees/",
  ]),
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // The rules of hooks, for the React app only.
    files: ["packages/app/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    // Plain JavaScript (this file) is not part of any tsconfig project.
    files: ["**/*.js"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // The spike's page and its service worker are plain scripts for a browser (not modules,
    // not Node), so they name the globals of a page, and of a worker, that they use.
    files: ["tools/spike/site/spike.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        Blob: "readonly",
        MediaMetadata: "readonly",
        MessageChannel: "readonly",
        URL: "readonly",
        caches: "readonly",
        clearTimeout: "readonly",
        console: "readonly",
        document: "readonly",
        fetch: "readonly",
        indexedDB: "readonly",
        localStorage: "readonly",
        location: "readonly",
        navigator: "readonly",
        setTimeout: "readonly",
        window: "readonly",
      },
    },
  },
  {
    // The page script of a narrated deck (packages/kits/src/deck/deck.js) is a plain script for a
    // browser too. It runs in a sandboxed frame, so it names only the globals of a page.
    files: ["packages/kits/src/deck/deck.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        document: "readonly",
        history: "readonly",
        localStorage: "readonly",
        location: "readonly",
        window: "readonly",
      },
    },
  },
  {
    files: ["tools/spike/site/sw.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        Headers: "readonly",
        Request: "readonly",
        Response: "readonly",
        URL: "readonly",
        caches: "readonly",
        clients: "readonly",
        console: "readonly",
        fetch: "readonly",
        self: "readonly",
      },
    },
  },
  // Last, so that it switches off every rule that Prettier handles.
  eslintConfigPrettier,
);
