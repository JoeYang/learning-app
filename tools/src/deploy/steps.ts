import { basename, join, resolve } from "node:path";
import { smoke, type Fetcher } from "./publish";
import { DeployError } from "./run";
import {
  fetchPublicKey,
  newKeys,
  newOwnerToken,
  ownerTokenFile,
  parameterExists,
  parameters,
  publicKeyFile,
  setPasscode,
  standInPublicKey,
} from "./secrets";
import {
  present,
  whyOf,
  type ActionOptions,
  type Paths,
  type Session,
} from "./session";

/**
 * Step 3. The signing key pair: made once, and kept after that. A laptop that lacks the
 * public half fetches it. A dry run, which must not make keys, plans with a stand-in
 * public key that is made on this laptop and never uploaded. Answers the path of the
 * public key that Terraform is to read.
 */
export async function keysStep(
  options: ActionOptions,
  { env, report }: Session,
  paths: Paths,
): Promise<string> {
  const { run, dryRun } = options;
  const aws = { run, env };
  const dir = paths.deployDir;
  const real = join(dir, publicKeyFile);
  report.say("3. The signing key pair");

  let exists: boolean;
  try {
    exists = await parameterExists(parameters.signingKey, aws);
  } catch (error) {
    const trouble = `could not look for ${parameters.signingKey}: ${whyOf(error)}`;
    if (!dryRun) {
      throw new DeployError("keys", trouble, { cause: error });
    }
    report.note(trouble);
    exists = false;
  }

  if (exists) {
    if (!(await present(real))) {
      try {
        await fetchPublicKey({ run, env, dir });
      } catch (error) {
        if (!dryRun) {
          throw error;
        }
        report.note(whyOf(error));
        return await standInPublicKey({ dir });
      }
    }
    report.say("   the keys exist and are kept");
    return real;
  }
  await newKeys({ run, env, dir, report, dryRun });
  return dryRun ? await standInPublicKey({ dir }) : real;
}

/**
 * Step 5. The passcode: from the file when there is one, else kept if it is already set.
 * A real run with neither stops here, after Terraform, and says what to do. In a dry run
 * a file that a real run would refuse is a note, so that the rest is still shown.
 */
export async function passcodeStep(
  options: ActionOptions & { passcodeFile?: string | undefined },
  { env, report }: Session,
  paths: Paths,
): Promise<void> {
  const { run, dryRun } = options;
  const file = resolve(
    options.root,
    options.passcodeFile ?? join(paths.deployDir, "passcode.txt"),
  );
  report.say("5. The passcode");
  if (await present(file)) {
    try {
      await setPasscode({
        run,
        env,
        dir: paths.deployDir,
        report,
        dryRun,
        file,
      });
    } catch (error) {
      if (!dryRun || !(error instanceof DeployError)) {
        throw error;
      }
      report.note(`a real run would stop at the passcode: ${error.message}`);
      return;
    }
    if (!dryRun) {
      report.say(`   set from ${basename(file)}; delete that file now`);
    }
    return;
  }

  let isSet: boolean;
  try {
    isSet = await parameterExists(parameters.passcodeHash, { run, env });
  } catch (error) {
    const trouble = `could not look for ${parameters.passcodeHash}: ${whyOf(error)}`;
    if (!dryRun) {
      throw new DeployError("passcode", trouble, { cause: error });
    }
    report.note(trouble);
    isSet = false;
  }
  if (isSet) {
    report.say("   already set; kept");
  } else if (dryRun) {
    report.say("   none yet (see the note at the end)");
    report.note(
      `no passcode yet: before a real run, put it on one line in ${file}`,
    );
  } else {
    throw new DeployError(
      "passcode",
      `the resources exist, but no passcode is set. Put it on one line in ${file} and run this again; it carries on from here.`,
    );
  }
}

/**
 * Step 5b. The owner token: made when its hash is not in Parameter Store yet, and kept
 * when it is, so that a deploy never locks Claude out of the owner API. A hash with no
 * token file on this laptop is kept too, and the step says so, because the token cannot
 * be had from its hash: `new-owner-token` makes a new one. In a dry run the lines say
 * what a real run would do, and nothing is made.
 */
export async function ownerTokenStep(
  options: ActionOptions,
  { env, report }: Session,
  paths: Paths,
): Promise<void> {
  const { run, dryRun } = options;
  report.say("5b. The owner token");
  let isSet: boolean;
  try {
    isSet = await parameterExists(parameters.ownerTokenHash, { run, env });
  } catch (error) {
    const trouble = `could not look for ${parameters.ownerTokenHash}: ${whyOf(error)}`;
    if (!dryRun) {
      throw new DeployError("owner token", trouble, { cause: error });
    }
    report.note(trouble);
    isSet = false;
  }
  const file = join(paths.deployDir, ownerTokenFile);
  if (isSet) {
    report.say("   already set; kept");
    if (!(await present(file))) {
      report.say(
        `   but ${file} is not on this laptop, and the token cannot be had from its hash: to make a new one, run "npm run deploy -- new-owner-token --profile ${options.profile}"`,
      );
    }
    return;
  }
  await newOwnerToken({ run, env, dir: paths.deployDir, report, dryRun });
}

/**
 * Step 7. What a browser with no cookies gets from the site. A real run only: a dry run
 * has no new site to ask. Any PROBLEM line stops the deploy, with an exit code that says so.
 */
export async function smokeStep(
  options: ActionOptions & { fetcher?: Fetcher | undefined },
  { report }: Session,
  address: string,
): Promise<void> {
  report.say("7. What a browser with no cookies gets");
  const lines = await smoke(new URL(address).host, options.fetcher);
  for (const line of lines) {
    report.say(`   ${line}`);
  }
  const problems = lines.filter((line) => line.startsWith("PROBLEM")).length;
  if (problems > 0) {
    throw new DeployError(
      "smoke check",
      `${String(problems)} problem(s) above. A new CloudFront site can take ten minutes or more to start answering: wait, then run "npm run deploy -- publish --profile ${options.profile}" to check again.`,
    );
  }
}
