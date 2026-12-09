import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { StudyError, readRegularFile } from "@joes-learning-app/mcp";
import {
  MANIFEST_MAX_BYTES,
  manifestSchema,
  type ItemsIndexEntry,
  type Manifest,
} from "@joes-learning-app/schema";
import { codeOf, itemFolder } from "./folder";

export interface SeedOptions {
  /** The `content/` folder. */
  readonly contentDir: string;
  /** The `publishedAt` of every item: one time, so that the items keep the order of their ids. */
  readonly publishedAt: string;
  /** Takes one line of the terminal for each folder that was left out, and for a content/ that cannot be read. */
  readonly log: (line: string) => void;
}

/** A line that holds no control character, so that nothing in a file name or a manifest can drive the terminal. */
export const tidy = (text: string): string => text.replace(/\p{Cc}/gu, "?");

/** The first problem of a record that the schema refused, as `where: what`. */
export function firstIssue(error: {
  readonly issues: readonly {
    readonly path: readonly PropertyKey[];
    readonly message: string;
  }[];
}): string {
  const issue = error.issues[0];
  const where = issue?.path.map(String).join(".") ?? "";
  return `${where === "" ? "" : `${where}: `}${issue?.message ?? "not valid"}`;
}

/** What reading a folder came to: its manifest, a reason it is not an item, or nothing (no manifest.json). */
type Found =
  { readonly manifest: Manifest } | { readonly reason: string } | undefined;

async function read(contentDir: string, name: string): Promise<Found> {
  let folder: string;
  try {
    folder = await itemFolder(contentDir, name);
  } catch (error) {
    if (error instanceof StudyError) {
      return { reason: error.message };
    }
    throw error;
  }
  let text: string;
  try {
    const { bytes } = await readRegularFile({
      file: join(folder, "manifest.json"),
      what: "manifest.json",
      maxBytes: MANIFEST_MAX_BYTES,
      limit: "256 KiB",
    });
    text = bytes.toString("utf8");
  } catch (error) {
    if (!(error instanceof StudyError)) {
      throw error;
    }
    // A folder with no manifest.json is not an item: content/src and content/test are not.
    return error.kind === "not-found" ? undefined : { reason: error.message };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { reason: "manifest.json is not JSON." };
  }
  const parsed = manifestSchema.safeParse(value);
  if (!parsed.success) {
    return {
      reason: `manifest.json is not a valid manifest (${firstIssue(parsed.error)}).`,
    };
  }
  if (parsed.data.id !== name) {
    return {
      reason: `its manifest has the id ${JSON.stringify(parsed.data.id)}, which is not the name of the folder.`,
    };
  }
  return { manifest: parsed.data };
}

/**
 * The items of `content/`, for the dev site's index: every folder `content/<id>` that has a
 * `manifest.json` which the schema accepts and whose `id` is the folder's name. The folders
 * are read again on every call. A folder with no manifest.json (`content/src`, `content/test`)
 * and a plain file are left out without a word. Anything else that is left out gets one line
 * in `log`, which names the folder (as JSON) and says why: a manifest that is not JSON or not
 * valid, an id that is not the folder's name, a folder or a manifest.json that is a link, a
 * named pipe or too big. Nothing is followed through a link, and nothing waits on a pipe.
 * A `content/` that is missing is no items and no line.
 */
export async function seedItems(
  options: SeedOptions,
): Promise<ItemsIndexEntry[]> {
  const { contentDir, publishedAt, log } = options;
  let entries;
  try {
    entries = await readdir(contentDir, { withFileTypes: true });
  } catch (error) {
    if (codeOf(error) !== "ENOENT") {
      log(
        `content/ could not be read (${codeOf(error)}), so there are no items`,
      );
    }
    return [];
  }
  const items: ItemsIndexEntry[] = [];
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const skip = (reason: string): void => {
      log(
        tidy(
          `skipped the item folder ${JSON.stringify(entry.name)}: ${reason}`,
        ),
      );
    };
    if (entry.isSymbolicLink()) {
      skip("it is a link, which is not followed.");
      continue;
    }
    if (!entry.isDirectory()) {
      continue;
    }
    const found = await read(contentDir, entry.name);
    if (found === undefined) {
      continue;
    }
    if ("reason" in found) {
      skip(found.reason);
    } else {
      items.push({ manifest: found.manifest, publishedAt });
    }
  }
  return items;
}
