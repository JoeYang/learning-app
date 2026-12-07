import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { startDevSite, type LaunchOptions } from "./launch";

const usage = `Usage: npm run dev

  Shows the app at http://127.0.0.1:5173 with the items of content/, and answers its
  requests to the site (/api/* and /items/*) itself. It takes no options: it listens on
  127.0.0.1 only, on port 5173.`;

/** What the command needs from outside. A test gives fakes. */
export interface CliDeps {
  /** Prints a line on stdout. */
  readonly say: (line: string) => void;
  /** Prints a line on stderr. */
  readonly complain: (line: string) => void;
  /** Starts the dev site. Default: `startDevSite`. */
  readonly start?:
    ((options: LaunchOptions) => Promise<{ printUrls(): void }>) | undefined;
}

/**
 * Starts the dev site and answers 0 once it listens (the server keeps the process alive), 1 when
 * it could not start (the port is taken, for one), and 2 for any argument: there is nothing to
 * set, and above all no way to name another host.
 */
export async function cli(
  argv: readonly string[],
  deps: CliDeps,
): Promise<number> {
  if (argv.length > 0) {
    deps.complain(
      `dev site: takes no options, but was given ${argv.join(" ")}`,
    );
    deps.complain(usage);
    return 2;
  }
  try {
    const server = await (deps.start ?? startDevSite)({
      log: (line) => {
        deps.say(`dev site: ${line}`);
      },
    });
    server.printUrls();
    return 0;
  } catch (error) {
    deps.complain(
      `dev site: it could not start: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }
}

/** Whether this file is the program that was started, and not something that imports it. */
function isEntry(): boolean {
  const entry = process.argv[1];
  try {
    return (
      entry !== undefined &&
      import.meta.url === pathToFileURL(realpathSync(entry)).href
    );
  } catch {
    return false;
  }
}

/** Run as a program: `tsx tools/src/dev-site/cli.ts`, which `npm run dev` does. */
if (isEntry()) {
  process.exitCode = await cli(process.argv.slice(2), {
    say: (line) => {
      console.log(line);
    },
    complain: (line) => {
      console.error(line);
    },
  });
}
