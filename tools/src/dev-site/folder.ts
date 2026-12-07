import { basename, dirname, join } from "node:path";
import { StudyError, resolveItemFolder } from "@joes-learning-app/mcp";

/** The error code of a failed file call, such as `ENOENT`, or `unknown`. */
export function codeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "unknown";
}

/**
 * The real folder of the item `id`, which is `content/<id>`, or a `StudyError`. The folder is
 * resolved as publishing resolves it (`resolveItemFolder`): through every link, and only a
 * direct child of the real `content/` is accepted. The dev site is stricter in one way. A
 * folder that is reached through a link, even to another folder of content/, is refused too:
 * the real folder must have the name `id`.
 */
export async function itemFolder(
  contentDir: string,
  id: string,
): Promise<string> {
  const real = await resolveItemFolder(
    {
      repoRoot: dirname(contentDir),
      contentDir,
      // Not used by resolveItemFolder.
      resultsFile: "",
      sessionFile: "",
    },
    join(contentDir, id),
  );
  if (basename(real) !== id) {
    throw new StudyError(
      "rejected",
      "the item folder is a link, which is not followed.",
    );
  }
  return real;
}
