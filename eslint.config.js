import eslint from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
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
    // Plain JavaScript (this file) is not part of any tsconfig project.
    files: ["**/*.js"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  // Last, so that it switches off every rule that Prettier handles.
  eslintConfigPrettier,
);
