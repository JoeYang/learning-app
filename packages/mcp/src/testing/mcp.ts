import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach } from "vitest";
import { createServer, type ServerDeps } from "../server";
import { clientFor } from "./harness";
import { passingCheck, type World } from "./world";

/** Helpers for tests that call the tools through an MCP client, as Claude Code does. */

/**
 * Makes `connect`, which starts the MCP server in this process for the fake site and repo of
 * `world` and answers a client joined to it. The clients are closed after each test. Call it
 * once, at the top of the file.
 */
export function useServer(world: World) {
  const open: Client[] = [];
  afterEach(async () => {
    await Promise.all(open.splice(0).map((client) => client.close()));
  });
  return async (overrides: Partial<ServerDeps> = {}): Promise<Client> => {
    const server = createServer({
      context: () =>
        Promise.resolve({
          client: clientFor(world.fake),
          paths: world.repo.paths,
        }),
      checkItem: passingCheck,
      log: () => undefined,
      ...overrides,
    });
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "0.0.0" });
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
    open.push(client);
    return client;
  };
}

/** The text of the first block of a tool's answer, and whether it is an error. */
export async function call(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<{ text: string; isError: boolean }> {
  const result = await client.callTool({ name, arguments: args });
  const [block] = result.content as { type: string; text?: string }[];
  return { text: block?.text ?? "", isError: result.isError === true };
}
