import { stat } from "node:fs/promises";
import { join } from "node:path";
import type { packageLambda } from "./lambda";
import type { Env, Report, Runner } from "./run";
import { signIn } from "./signin";

/** What every action needs. */
export interface ActionOptions {
  /** The AWS profile that may change the site. */
  readonly profile: string;
  /** Change nothing on AWS: show what would be done. */
  readonly dryRun: boolean;
  /** The root of the repository. */
  readonly root: string;
  readonly run: Runner;
  readonly say: (line: string) => void;
  /** The environment to start from. Default: this process's. */
  readonly base?: Env | undefined;
  /** Parts of the deploy that a test replaces. */
  readonly steps?:
    { readonly packageLambda?: typeof packageLambda } | undefined;
}

/** Where the deploy's folders are. */
export interface Paths {
  /** The Terraform files. */
  readonly infraDir: string;
  /** The deploy's private working files: the zip, the plan, the keys, the passcode file. */
  readonly deployDir: string;
  /** The built app. */
  readonly distDir: string;
  /** The built spike, which is published at /spike/. */
  readonly spikeDir: string;
}

export function pathsFor(root: string): Paths {
  return {
    infraDir: join(root, "infra"),
    deployDir: join(root, ".deploy"),
    distDir: join(root, "packages/app/dist"),
    spikeDir: join(root, "tools/spike/dist"),
  };
}

/** A signed-in session: the keys for every program, where each step reports, and the notes. */
export interface Session {
  readonly env: Env;
  readonly report: Report;
  readonly notes: string[];
}

async function open(options: ActionOptions): Promise<Session> {
  const notes: string[] = [];
  const report: Report = {
    say: options.say,
    note: (text) => {
      notes.push(text);
    },
  };
  const env = await signIn({
    profile: options.profile,
    run: options.run,
    report,
    dryRun: options.dryRun,
    base: options.base,
  });
  return { env, report, notes };
}

/** What a dry run ends with, whether it got to the end or stopped on the way. */
function sayNotes(options: ActionOptions, session: Session): void {
  for (const note of session.notes.splice(0)) {
    options.say(`Note: ${note}`);
  }
}

/**
 * Signs in, runs the steps of an action, and ends it: a dry run says "Dry run: nothing was
 * changed on AWS." and then its notes (also when it stops on the way, so that the notes
 * that explain the stop are not lost).
 */
export async function withSession<T>(
  options: ActionOptions,
  steps: (session: Session) => Promise<T>,
): Promise<T> {
  const opened = await open(options);
  let result: T;
  try {
    result = await steps(opened);
  } catch (error) {
    if (options.dryRun) {
      sayNotes(options, opened);
    }
    throw error;
  }
  if (options.dryRun) {
    options.say("Dry run: nothing was changed on AWS.");
    sayNotes(options, opened);
  }
  return result;
}

/** Whether a file is there. Any trouble but "not there" is passed on. */
export async function present(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as { code?: unknown }).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

export function whyOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
