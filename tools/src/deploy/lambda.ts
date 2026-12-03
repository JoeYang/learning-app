import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { build as esbuild } from "esbuild";
import { zipSync, type Zippable } from "fflate";
import { DeployError, type Report } from "./run";

/** The Lambda's entry, from the root of the repository. Its name is the handler's file. */
const defaultEntry = "packages/api/src/lambda.ts";

/**
 * Every date in the zip: the same code must give the same bytes, whenever and wherever it
 * is built. The zip format keeps a date as local clock fields, and fflate reads them in
 * the local time zone, so the date is made in it, as 1 Jan 2020, 00:00 on that clock.
 */
function fixedDate(): Date {
  return new Date(2020, 0, 1, 0, 0, 0);
}

/** A regular file, readable by everyone: Lambda cannot run a file that has no mode. */
const fileMode = (0o100644 << 16) >>> 0;

export interface PackageOptions {
  /** The root of the repository. */
  readonly root: string;
  /** The folder for the deploy's private files (.deploy). The zip is made in it. */
  readonly outDir: string;
  readonly report: Report;
  /** The Lambda's entry. Default: packages/api/src/lambda.ts under `root`. */
  readonly entry?: string | undefined;
  /** esbuild's build. A test gives it a fake. */
  readonly build?: typeof esbuild | undefined;
}

export interface Packaged {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
}

/** The Node major that the Lambda runs, from .nvmrc: the bundle is made for it. */
async function nodeMajor(root: string): Promise<string> {
  const found = /^v?(\d+)/.exec(await readFile(join(root, ".nvmrc"), "utf8"));
  if (found?.[1] === undefined) {
    throw new Error(".nvmrc does not start with a Node version");
  }
  return found[1];
}

/** esbuild's own words for a failed build: the first few messages. */
function buildTrouble(error: unknown): string {
  if (typeof error === "object" && error !== null && "errors" in error) {
    const messages = (
      error as {
        errors: {
          text: string;
          location?: { file: string; line: number } | null;
        }[];
      }
    ).errors;
    const shown = messages.slice(0, 3).map((message) => {
      const where =
        message.location === undefined || message.location === null
          ? ""
          : ` (${message.location.file}:${String(message.location.line)})`;
      return `${message.text}${where}`;
    });
    if (shown.length > 0) {
      return shown.join("; ");
    }
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * Step 2. Makes `.deploy/lambda.zip` from packages/api's Lambda entry: one ES module for
 * the Node runtime (the major in .nvmrc), with the AWS SDK inside it, because the Node
 * runtime does not carry the SDK. The zip holds that one file, named after the entry
 * (lambda.mjs, which the handler `lambda.handler` in infra/api.tf names), with a fixed
 * date and a readable mode, so that the same code gives the same bytes.
 *
 * The zip is written to a temporary name and renamed into place, so a failed build, or a
 * failed write, leaves the old zip as it was.
 */
export async function packageLambda(
  options: PackageOptions,
): Promise<Packaged> {
  const { root, outDir, report } = options;
  const bundle = options.build ?? esbuild;
  const entry = resolve(root, options.entry ?? defaultEntry);
  const stem = basename(entry, extname(entry));
  const name = `${stem}.mjs`;
  const target = join(outDir, "lambda.zip");
  const temporary = join(outDir, "lambda.zip.new");

  report.say("2. The Lambda's code");
  try {
    const major = await nodeMajor(root);
    const built = await bundle({
      entryPoints: [entry],
      outfile: name,
      write: false,
      bundle: true,
      platform: "node",
      format: "esm",
      target: `node${major}`,
      absWorkingDir: root,
      legalComments: "none",
      logLevel: "silent",
      // The SDK's CommonJS parts call require(); an ES module has none of its own.
      banner: {
        js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
      },
    });
    const code = built.outputFiles[0]?.contents;
    if (code === undefined) {
      throw new Error("the build made no file");
    }

    const files: Zippable = {
      [name]: [code, { mtime: fixedDate(), os: 3, attrs: fileMode, level: 9 }],
    };
    const bytes = zipSync(files);

    await mkdir(outDir, { recursive: true, mode: 0o700 });
    try {
      await writeFile(temporary, bytes, { mode: 0o600 });
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    report.say(
      `   packaged: lambda.zip (${String(Math.round(bytes.length / 1024))} KiB, sha256 ${sha256.slice(0, 12)})`,
    );
    return { path: target, bytes: bytes.length, sha256 };
  } catch (error) {
    throw new DeployError(
      "package",
      `the Lambda was not packaged: ${buildTrouble(error)}`,
      { cause: error },
    );
  }
}
