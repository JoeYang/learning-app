import { join, resolve } from "node:path";
import { checks } from "./checks";
import { packageLambda } from "./lambda";
import { publish, type Fetcher } from "./publish";
import { newKeys, newOwnerToken, removeStandIn, setPasscode } from "./secrets";
import { pathsFor, withSession, type ActionOptions } from "./session";
import { keysStep, ownerTokenStep, passcodeStep, smokeStep } from "./steps";
import { terraformStep } from "./terraform";

export type { ActionOptions } from "./session";

export interface DeployOptions extends ActionOptions {
  /** Apply the plan without asking. */
  readonly yes: boolean;
  /** The file that holds the passcode. Default: .deploy/passcode.txt. */
  readonly passcodeFile?: string | undefined;
  /** Asks a question; answers what was typed, or null at the end of input. */
  readonly ask: (question: string) => Promise<string | null>;
  /** How the smoke check reaches the site. Default: the network. */
  readonly fetcher?: Fetcher | undefined;
}

/**
 * The whole deploy, in order: sign in, checks, package, keys, Terraform, passcode,
 * publish, smoke check. It is safe to run again: what is done is kept and skipped. A
 * dry run does every step that does not change AWS, and ends with "Dry run: nothing was
 * changed on AWS." and its notes. Answers the site's address.
 */
export async function deploy(
  options: DeployOptions,
): Promise<string | undefined> {
  const paths = pathsFor(options.root);
  const { run, dryRun } = options;
  try {
    return await withSession(options, async (opened) => {
      const { env, report } = opened;
      await checks({ run, report, dryRun });
      await (options.steps?.packageLambda ?? packageLambda)({
        root: options.root,
        outDir: paths.deployDir,
        report,
      });
      const publicKey = await keysStep(options, opened, paths);
      await terraformStep({
        run,
        env,
        report,
        dryRun,
        yes: options.yes,
        infraDir: paths.infraDir,
        deployDir: paths.deployDir,
        lambdaZip: join(paths.deployDir, "lambda.zip"),
        publicKeyFile: publicKey,
        ask: options.ask,
      });
      await passcodeStep(options, opened, paths);
      await ownerTokenStep(options, opened, paths);
      const address = await publish({
        run,
        env,
        report,
        dryRun,
        infraDir: paths.infraDir,
        distDir: paths.distDir,
        spikeDir: paths.spikeDir,
      });
      if (!dryRun && address !== undefined) {
        await smokeStep(options, opened, address);
        report.say(`Done: ${address}`);
      } else {
        report.say(
          "7. Smoke check: would ask the site what it gives a browser with no cookies",
        );
      }
      return address;
    });
  } finally {
    // A dry run leaves no stand-in key, and a real run never made one.
    await removeStandIn({ dir: paths.deployDir });
  }
}

/** Afterwards: build the app, upload what is committed and check the gate. */
export async function publishAction(
  options: ActionOptions & { fetcher?: Fetcher | undefined },
): Promise<string | undefined> {
  const paths = pathsFor(options.root);
  return await withSession(options, async (opened) => {
    const address = await publish({
      run: options.run,
      env: opened.env,
      report: opened.report,
      dryRun: options.dryRun,
      infraDir: paths.infraDir,
      distDir: paths.distDir,
      spikeDir: paths.spikeDir,
    });
    if (!options.dryRun && address !== undefined) {
      await smokeStep(options, opened, address);
      opened.report.say(`Published: ${address}`);
    }
    return address;
  });
}

/** Stores the hash of the passcode that a file holds. */
export async function setPasscodeAction(
  options: ActionOptions & { file: string },
): Promise<void> {
  const paths = pathsFor(options.root);
  await withSession(options, async ({ env, report }) => {
    await setPasscode({
      run: options.run,
      env,
      dir: paths.deployDir,
      report,
      dryRun: options.dryRun,
      file: resolve(options.root, options.file),
    });
    if (!options.dryRun) {
      report.say(`The passcode is set. Delete ${options.file} now.`);
    }
  });
}

/**
 * Makes a new owner token, or replaces the old one: its hash goes to Parameter Store and
 * the token to .deploy/owner-token. The Lambda reads the new hash within 5 minutes, and
 * the old token works until then.
 */
export async function newOwnerTokenAction(
  options: ActionOptions,
): Promise<void> {
  const paths = pathsFor(options.root);
  await withSession(options, async ({ env, report }) => {
    const path = await newOwnerToken({
      run: options.run,
      env,
      dir: paths.deployDir,
      report,
      dryRun: options.dryRun,
    });
    if (!options.dryRun) {
      report.say(
        `The owner token is in ${path}. Give it to the MCP server in STUDY_OWNER_TOKEN, read from that file, never typed on a command line. The old token works for up to 5 minutes more.`,
      );
    }
  });
}

/** Makes new signing keys. Every device must log in again once deploy has run. */
export async function newKeysAction(options: ActionOptions): Promise<void> {
  const paths = pathsFor(options.root);
  await withSession(options, async ({ env, report }) => {
    await newKeys({
      run: options.run,
      env,
      dir: paths.deployDir,
      report,
      dryRun: options.dryRun,
    });
    if (!options.dryRun) {
      report.say(
        "New keys are stored. Run deploy so that CloudFront gets the public key; every device must then log in again.",
      );
    }
  });
}
