import { realpath, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { codeOf } from "./session";
import { StudyError, type Paths } from "./types";

const NOT_IN_CONTENT =
  "only a folder directly inside content/ can be published, such as content/java-observer-1. Nothing was sent.";

/**
 * The real path of the item folder that `folder` names, or an error. `folder` is relative to the
 * repo root, or absolute. It is followed through every link first, and only a folder that is a
 * direct child of the real `content/` is accepted, so that `..`, an absolute path elsewhere and
 * a link that leads out all fail the same way: no file outside content/ is read or sent. The
 * message does not repeat a path that is outside content/, so that it tells nothing about it.
 * `outside` is that message, for a caller whose folder is not an item's.
 */
export async function resolveItemFolder(
  paths: Paths,
  folder: string,
  outside: string = NOT_IN_CONTENT,
): Promise<string> {
  const shown = folder.length > 100 ? `${folder.slice(0, 100)}…` : folder;
  let content: string;
  try {
    content = await realpath(paths.contentDir);
  } catch (error) {
    if (codeOf(error) === "ENOENT") {
      throw new StudyError(
        "not-found",
        "there is no content/ folder in the repo, so there is nothing to publish.",
      );
    }
    throw new StudyError(
      "local-file",
      `the content/ folder could not be read (${codeOf(error)}).`,
    );
  }
  let real: string;
  try {
    real = await realpath(resolve(paths.repoRoot, folder));
  } catch (error) {
    if (codeOf(error) === "ENOENT") {
      throw new StudyError("not-found", `there is no folder ${shown}.`);
    }
    throw new StudyError(
      "local-file",
      `the folder ${shown} could not be read (${codeOf(error)}).`,
    );
  }
  if (dirname(real) !== content) {
    throw new StudyError("rejected", outside);
  }
  if (!(await stat(real)).isDirectory()) {
    throw new StudyError("rejected", `${shown} is not a folder.`);
  }
  return real;
}
