import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CheckResult } from "@joes-learning-app/kits";
import { makeContext } from "./context";
import { createServer } from "./server";

/*
 * The entry of the study MCP server, run by Claude Code over stdio: `.mcp.json` starts it. It
 * writes nothing to stdout but the protocol (a log goes to stderr), and it starts without a
 * token or a session: each tool says what is missing when it is called.
 */

/** `check-item`, loaded when a publish needs it: the checker brings in Playwright, which a sync does not need. */
async function checkItem(folder: string): Promise<CheckResult> {
  const kits = await import("@joes-learning-app/kits");
  return kits.checkItem(folder);
}

try {
  const server = createServer({ context: makeContext(), checkItem });
  await server.connect(new StdioServerTransport());
} catch (error) {
  console.error(
    `study: the MCP server could not start (${error instanceof Error ? error.name : "unknown fault"})`,
  );
  process.exitCode = 1;
}
