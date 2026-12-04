import { realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  deploy,
  newKeysAction,
  newOwnerTokenAction,
  publishAction,
  setPasscodeAction,
  type ActionOptions,
  type DeployOptions,
} from "./deploy";
import type { Fetcher } from "./publish";
import { createRunner, DeployError, type Env, type Runner } from "./run";

const usage = `Usage:
  npm run deploy -- --profile NAME [--dry-run] [--yes] [--passcode-file FILE]
  npm run deploy -- publish --profile NAME [--dry-run]
  npm run deploy -- set-passcode FILE --profile NAME [--dry-run]
  npm run deploy -- new-keys --profile NAME [--dry-run]
  npm run deploy -- new-owner-token --profile NAME [--dry-run]

  deploy        (the default) every step, in order; asks before it applies
  publish       afterwards: build the app, upload it, check the gate
  set-passcode  store the hash of the passcode that FILE holds on one line
  new-keys      make new signing keys (every device must log in again)
  new-owner-token  make or replace the owner token: its hash goes to Parameter
                   Store, the token to .deploy/owner-token

  --profile NAME       the AWS profile that may change the site (required)
  --dry-run            show every step; change nothing on AWS
  --yes                apply the plan without asking (deploy only)
  --passcode-file FILE the passcode, on one line (deploy only; default .deploy/passcode.txt)`;

/** The actions of the command. A test gives it others. */
export interface Actions {
  deploy(options: DeployOptions): Promise<unknown>;
  publish(
    options: ActionOptions & { fetcher?: Fetcher | undefined },
  ): Promise<unknown>;
  setPasscode(options: ActionOptions & { file: string }): Promise<unknown>;
  newKeys(options: ActionOptions): Promise<unknown>;
  newOwnerToken(options: ActionOptions): Promise<unknown>;
}

const realActions: Actions = {
  deploy,
  publish: publishAction,
  setPasscode: setPasscodeAction,
  newKeys: newKeysAction,
  newOwnerToken: newOwnerTokenAction,
};

export interface CliDeps {
  /** The root of the repository. */
  readonly root: string;
  readonly run: Runner;
  /** Prints a line on stdout. */
  readonly say: (line: string) => void;
  /** Prints a line on stderr. */
  readonly complain: (line: string) => void;
  /** Asks a question; answers what was typed, or null at the end of input. */
  readonly ask: (question: string) => Promise<string | null>;
  /** The environment to start from. Default: this process's. */
  readonly base?: Env | undefined;
  readonly actions?: Actions | undefined;
}

const actionNames = [
  "deploy",
  "publish",
  "set-passcode",
  "new-keys",
  "new-owner-token",
] as const;
type ActionName = (typeof actionNames)[number];

/** A command line that cannot be run: said before the usage, with exit code 2. */
class UsageError extends Error {}

function isAction(name: string): name is ActionName {
  return (actionNames as readonly string[]).includes(name);
}

function parse(argv: string[]) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    strict: true,
    options: {
      profile: { type: "string" },
      "dry-run": { type: "boolean" },
      yes: { type: "boolean" },
      "passcode-file": { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help === true) {
    return { help: true as const };
  }
  const [first, ...rest] = positionals;
  const action = first ?? "deploy";
  if (!isAction(action)) {
    throw new UsageError(`"${action}" is not an action.`);
  }
  const profile = values.profile;
  if (profile === undefined || profile === "") {
    throw new UsageError("--profile NAME is required.");
  }
  if (action !== "deploy" && values.yes === true) {
    throw new UsageError("--yes is only for the deploy.");
  }
  if (action !== "deploy" && values["passcode-file"] !== undefined) {
    throw new UsageError("--passcode-file is only for the deploy.");
  }
  if (action === "set-passcode" && rest.length !== 1) {
    throw new UsageError("set-passcode takes one file.");
  }
  if (action !== "set-passcode" && rest.length > 0) {
    throw new UsageError(`${action} takes no file.`);
  }
  return {
    help: false as const,
    action,
    profile,
    dryRun: values["dry-run"] === true,
    yes: values.yes === true,
    passcodeFile: values["passcode-file"],
    file: rest[0],
  };
}

/**
 * The command. Answers its exit code: 0 when the action finished, 1 when it stopped (a
 * "Stopped: ..." line says why, on stderr) and 2 when the command line cannot be run.
 */
export async function cli(argv: string[], deps: CliDeps): Promise<number> {
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(argv);
  } catch (error) {
    deps.complain(
      error instanceof Error
        ? (error.message.split("\n")[0] ?? "")
        : String(error),
    );
    deps.complain(usage);
    return 2;
  }
  if (parsed.help) {
    deps.say(usage);
    return 0;
  }
  const actions = deps.actions ?? realActions;
  const common: ActionOptions = {
    profile: parsed.profile,
    dryRun: parsed.dryRun,
    root: deps.root,
    run: deps.run,
    say: deps.say,
    base: deps.base,
  };
  try {
    switch (parsed.action) {
      case "deploy":
        await actions.deploy({
          ...common,
          yes: parsed.yes,
          passcodeFile: parsed.passcodeFile,
          ask: deps.ask,
        });
        break;
      case "publish":
        await actions.publish(common);
        break;
      case "set-passcode":
        await actions.setPasscode({ ...common, file: parsed.file ?? "" });
        break;
      case "new-keys":
        await actions.newKeys(common);
        break;
      case "new-owner-token":
        await actions.newOwnerToken(common);
        break;
    }
    return 0;
  } catch (error) {
    if (error instanceof DeployError) {
      deps.complain(`Stopped: ${error.message}`);
    } else {
      const why = error instanceof Error ? error.message : String(error);
      deps.complain(`Stopped: unexpected error: ${why}`);
    }
    return 1;
  }
}

/**
 * Asks a question on the terminal, one line. Answers what was typed, or null when the
 * input ends (a closed terminal, a pipe with nothing in it), so that nothing is taken for
 * a yes.
 */
export function createAsk(
  input: Readable,
  output: Writable,
): (question: string) => Promise<string | null> {
  return async (question) => {
    if (input.readableEnded || input.destroyed) {
      return null;
    }
    const lines = createInterface({ input, output });
    try {
      return await new Promise<string | null>((resolveAnswer) => {
        lines.once("close", () => {
          resolveAnswer(null);
        });
        lines.question(question, resolveAnswer);
      });
    } finally {
      lines.close();
    }
  };
}

/** The root of the repository: tools/src/deploy/ is three folders down. */
function repositoryRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
}

/** Run as a program: `tsx tools/src/deploy/cli.ts`, which `npm run deploy` does. */
async function main(): Promise<void> {
  const root = repositoryRoot();
  process.exitCode = await cli(process.argv.slice(2), {
    root,
    run: createRunner({ cwd: root }),
    say: (line) => {
      console.log(line);
    },
    complain: (line) => {
      console.error(line);
    },
    ask: createAsk(process.stdin, process.stdout),
  });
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

if (isEntry()) {
  await main();
}
