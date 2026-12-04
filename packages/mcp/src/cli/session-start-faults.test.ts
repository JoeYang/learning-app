import { chmod, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Reaction } from "../testing/fake-http";
import { event, useHookWorld } from "../testing/hook-world";
import type { HookIo } from "./session-start";

const { world, sessionFile, sync, hook } = useHookWorld();

describe("when the hook cannot find out, it says so on one line, and exits 0", () => {
  const FAULT = /^study: could not check for new results \((.+)\)$/;

  async function faulty(options: Partial<HookIo> = {}) {
    const { lines, code } = await hook(options);
    expect(code).toBe(0);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(FAULT);
    return lines[0] ?? "";
  }

  const siteFaults: [string, Reaction, string][] = [
    ["the site answers 503", { status: 503, body: { error: "down" } }, "503"],
    [
      "the token is refused",
      { status: 401, body: { error: "no" } },
      "owner token",
    ],
    ["the site answers 429", { status: 429, body: { error: "no" } }, "429"],
    ["the answer is broken JSON", "malformed", "not JSON"],
    ["the connection is cut", "reset", "connection"],
    ["the site shows the login page", "html", "login page"],
  ];

  it.each(siteFaults)("%s", async (_name, reaction, says) => {
    await sync(event(1));
    world.fake.fail("/api/owner/results", reaction);
    expect(await faulty()).toContain(says);
  });

  it("the site is down", async () => {
    await world.fake.stop();
    expect(await faulty()).toContain("refused the connection");
  });

  it("the site never answers: it stops after the time it has", async () => {
    world.fake.fail("/api/owner/results", "hang");
    const started = Date.now();
    expect(await faulty({ timeoutMs: 200 })).toContain("did not answer");
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it("there is no token", async () => {
    expect(
      await faulty({ env: { STUDY_SESSION_FILE: sessionFile() } }),
    ).toContain("STUDY_OWNER_TOKEN is not set");
  });

  it("there is no session file", async () => {
    expect(
      await faulty({
        env: {
          STUDY_OWNER_TOKEN: world.fake.token,
          STUDY_SESSION_FILE: join(world.repo.root, "none.json"),
        },
      }),
    ).toContain("no session file");
  });

  it("the session file can be read by others", async () => {
    await chmod(sessionFile(), 0o644);
    expect(await faulty()).toContain("other users");
  });

  it("the results file has a bad line", async () => {
    await mkdir(join(world.repo.root, "results"), { recursive: true });
    await writeFile(world.repo.paths.resultsFile, "not json\n");
    const line = await faulty();
    expect(line).toContain("line 1");
    expect(world.fake.requests).toEqual([]);
  });

  it("never shows the token, a cookie or a long message", async () => {
    world.fake.fail("/api/owner/results", {
      status: 400,
      body: { error: `refused ${world.fake.token}` },
    });
    const line = await faulty();
    expect(line).not.toContain(world.fake.token);
    for (const value of Object.values(world.fake.cookies)) {
      expect(line).not.toContain(value);
    }
    expect(line.length).toBeLessThan(250);
  });
});
