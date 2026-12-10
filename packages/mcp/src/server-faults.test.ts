import { describe, expect, it, vi } from "vitest";
import { call, useServer } from "./testing/mcp";
import { useWorld } from "./testing/world";
import { StudyError } from "./types";

const world = useWorld();
const connect = useServer(world);

describe("a fault", () => {
  it("of the study kind is an error answer with its message", async () => {
    const client = await connect({
      context: () =>
        Promise.reject(new StudyError("not-signed-in", "run the login")),
    });
    expect(await call(client, "list_items")).toEqual({
      text: "run the login",
      isError: true,
    });
  });

  it("of any other kind is an internal error, logged without its message", async () => {
    const log = vi.fn();
    const client = await connect({
      context: () => Promise.reject(new TypeError("token abc-123456 is bad")),
      log,
    });
    const result = await call(client, "sync_results");
    expect(result.isError).toBe(true);
    expect(result.text).toContain("internal error");
    expect(result.text).not.toContain("abc-123456");
    expect(JSON.stringify(log.mock.calls)).not.toContain("abc-123456");
  });

  it("of the site is an error answer that names the cause", async () => {
    await world.fake.stop();
    const result = await call(await connect(), "list_items");
    expect(result.isError).toBe(true);
    expect(result.text).toContain("refused the connection");
  });

  it("in the input is refused before the tool runs", async () => {
    const client = await connect();
    const outcomes = await Promise.all([
      client
        .callTool({ name: "retire_item", arguments: { id: "Bad Id" } })
        .then((r) => r.isError === true)
        .catch(() => true),
      client
        .callTool({ name: "publish_item", arguments: {} })
        .then((r) => r.isError === true)
        .catch(() => true),
      client
        .callTool({ name: "no_such_tool", arguments: {} })
        .then((r) => r.isError === true)
        .catch(() => true),
    ]);
    expect(outcomes).toEqual([true, true, true]);
    expect(world.fake.requests).toEqual([]);
  });
});
