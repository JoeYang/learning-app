import { resolve } from "node:path";
import { newKeys, setPasscode } from "./secrets";
import { pathsFor, withSession, type ActionOptions } from "./session";

export type { ActionOptions } from "./session";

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
