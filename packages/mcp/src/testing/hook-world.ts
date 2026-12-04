import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach } from "vitest";
import { main, type HookIo } from "../cli/session-start";
import { writeSession } from "../session";
import { answerEvent, idN, minutesPast9 } from "./events";
import { useWorld, type World } from "./world";

/** What a test of the SessionStart hook works with: a world that is signed in, and helpers. */
export interface HookWorld {
  readonly world: World;
  /** Where the session file is. */
  readonly sessionFile: () => string;
  /** Writes the events that are synced already, as `sync_results` writes them. */
  readonly sync: (...events: ReturnType<typeof event>[]) => Promise<void>;
  /** Runs the hook; answers what it printed and its exit code. */
  readonly hook: (
    options?: Partial<HookIo>,
  ) => Promise<{ lines: string[]; code: number }>;
}

/** An answer event that the server received `minute` minutes after 09:00 on 4 Dec 2026. */
export const event = (n: number, minute = n) =>
  answerEvent({ id: idN(n), received: minutesPast9(minute) });

/**
 * Starts a fake site (with a page size of 3) and a repo before each test of the file that calls
 * it, and signs in: the session file is there, and the token is in the environment.
 */
export function useHookWorld(): HookWorld {
  const world = useWorld({ pageSize: 3 });
  const sessionFile = (): string => join(world.repo.root, "session.json");
  beforeEach(async () => {
    await writeSession(sessionFile(), {
      site: world.fake.url,
      cookies: world.fake.cookies,
      savedAt: "2026-12-04T09:00:00.000Z",
    });
  });
  return {
    world,
    sessionFile,
    async sync(...events) {
      await mkdir(join(world.repo.root, "results"), { recursive: true });
      await writeFile(
        world.repo.paths.resultsFile,
        events.map((e) => `${JSON.stringify(e)}\n`).join(""),
      );
    },
    async hook(options = {}) {
      const lines: string[] = [];
      const code = await main({
        out: (line) => lines.push(line),
        env: {
          STUDY_OWNER_TOKEN: world.fake.token,
          STUDY_SESSION_FILE: sessionFile(),
        },
        repoRoot: world.repo.root,
        timeZone: "UTC",
        timeoutMs: 1000,
        ...options,
      });
      return { lines, code };
    },
  };
}
