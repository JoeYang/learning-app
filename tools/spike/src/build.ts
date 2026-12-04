import { realpathSync } from "node:fs";
import {
  cp,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { makeWav } from "./wav";

/** The one place in the item template where the audio goes. */
export const placeholder = "{{AUDIO_DATA_URI}}";

/** The listen that the page plays itself, with lock-screen controls. */
const defaultListenSeconds = 3 * 60;
/**
 * The clip inside the item. At 8 kHz and 8 bits, 10 minutes is 4.8 MB, which is 6.4 MB
 * as base64: inside the design's 5 to 20 MB for a narrated deck, and over 5 MiB too.
 */
const defaultItemSeconds = 10 * 60;

export interface BuildOptions {
  /** The folder of the page's own files. They are copied as they are. */
  readonly siteDir: string;
  /** The item's HTML, with `placeholder` where the audio goes. */
  readonly template: string;
  /** Where the built site is written. It is replaced as a whole. */
  readonly outDir: string;
  readonly listenSeconds?: number | undefined;
  readonly itemSeconds?: number | undefined;
}

export interface Built {
  /** The names of the files in the output folder. */
  readonly files: readonly string[];
}

/** The files that the build writes itself: a site folder may not hold them. */
const made = ["listen.wav", "item.html"] as const;

const reason = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Reads the template, and checks that it can make an item the spike can use. */
async function readTemplate(path: string): Promise<string> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    throw new Error(
      `spike build: the template could not be read: ${reason(error)}`,
      { cause: error },
    );
  }
  const count = text.split(placeholder).length - 1;
  if (count !== 1) {
    throw new Error(
      `spike build: the template must have ${placeholder} exactly one time, it has ${String(count)}`,
    );
  }
  // An item is one file with no outside address: R2 is only proved if it needs none.
  const outside = /https?:\/\/[^\s"'<>]*/i.exec(text);
  if (outside !== null) {
    throw new Error(
      `spike build: the template has an outside address, ${outside[0].slice(0, 60)}: an item must be one file with none`,
    );
  }
  return text;
}

/** Checks the site folder before anything is written. */
async function checkSite(siteDir: string): Promise<void> {
  let names: string[];
  try {
    names = await readdir(siteDir);
  } catch (error) {
    throw new Error(
      `spike build: the site folder could not be read: ${reason(error)}`,
      { cause: error },
    );
  }
  if (!names.includes("index.html")) {
    throw new Error(`spike build: the site folder has no index.html`);
  }
  for (const name of made) {
    if (names.includes(name)) {
      throw new Error(
        `spike build: the site folder has a ${name}, which the build writes itself`,
      );
    }
  }
}

/** Whether a path is there. */
const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

/**
 * Makes the folder that the deploy publishes at /spike/: the page's files as they are,
 * `listen.wav` (made here, never committed) and `item.html`, which is the template with
 * a clip as one `data:audio/wav;base64` address inside it, so that it is one file.
 *
 * Everything is checked first and written to a folder beside the output, which is then
 * renamed into place. A build that fails leaves the old output as it was.
 */
export async function build(options: BuildOptions): Promise<Built> {
  const { siteDir, outDir } = options;
  const html = await readTemplate(options.template);
  await checkSite(siteDir);
  let listen: Uint8Array;
  let clip: Uint8Array;
  try {
    listen = makeWav(options.listenSeconds ?? defaultListenSeconds);
    clip = makeWav(options.itemSeconds ?? defaultItemSeconds);
  } catch (error) {
    throw new Error(`spike build: ${reason(error)}`, { cause: error });
  }
  const item = html.replace(
    placeholder,
    () => `data:audio/wav;base64,${Buffer.from(clip).toString("base64")}`,
  );

  const fresh = await mkdtemp(`${outDir}.new-`);
  const old = `${outDir}.old`;
  try {
    await cp(siteDir, fresh, { recursive: true });
    await writeFile(join(fresh, "listen.wav"), listen);
    await writeFile(join(fresh, "item.html"), item);

    await rm(old, { recursive: true, force: true });
    const replacing = await exists(outDir);
    if (replacing) {
      await rename(outDir, old);
    }
    try {
      await rename(fresh, outDir);
    } catch (error) {
      if (replacing) {
        await rename(old, outDir);
      }
      throw error;
    }
    await rm(old, { recursive: true, force: true });
  } finally {
    await rm(fresh, { recursive: true, force: true });
  }
  return { files: (await readdir(outDir)).sort() };
}

/** Run as a program: `tsx tools/spike/src/build.ts`, which `npm run spike:build` does. */
async function main(): Promise<void> {
  const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const built = await build({
    siteDir: join(here, "site"),
    template: join(here, "item.template.html"),
    outDir: join(here, "dist"),
  });
  console.log(`spike built: ${built.files.join(", ")}`);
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
  try {
    await main();
  } catch (error) {
    console.error(reason(error));
    process.exitCode = 1;
  }
}
