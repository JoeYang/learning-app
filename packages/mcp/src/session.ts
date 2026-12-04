import { randomBytes } from "node:crypto";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { utcTimestamp } from "@joes-learning-app/schema";
import { z } from "zod";
import { cookieNameSchema, cookieValueSchema } from "./cookies";
import { checkSite } from "./site";
import { StudyError, type Session } from "./types";

/** What to run when there is no usable session. Every not-signed-in message ends with it. */
export const LOGIN_HINT = "run `npm run study-login` to sign in";

/** The most bytes of a session file that is read: a real one is under 2 KiB. */
const SESSION_MAX_BYTES = 64 * 1024;

/**
 * Where the session is kept: `STUDY_SESSION_FILE` when it is set (an absolute path, so that
 * the working directory of whoever starts the server cannot change it), else
 * `$XDG_CONFIG_HOME/joes-learning-app/session.json`, else `~/.config/...`. A blank value
 * counts as unset, because `.mcp.json` passes an empty one when the person set none.
 */
export function sessionPath(
  env: Readonly<Record<string, string | undefined>>,
  home: string,
): string {
  const file = env.STUDY_SESSION_FILE?.trim();
  if (file !== undefined && file !== "") {
    if (!isAbsolute(file)) {
      throw new StudyError(
        "config",
        "STUDY_SESSION_FILE must be an absolute path.",
      );
    }
    return file;
  }
  const xdg = env.XDG_CONFIG_HOME?.trim();
  const base =
    xdg !== undefined && xdg !== "" && isAbsolute(xdg)
      ? xdg
      : join(home, ".config");
  return join(base, "joes-learning-app", "session.json");
}

/** What a session file holds. The site must be exactly what `checkSite` makes of it. */
export const sessionSchema = z.strictObject({
  site: z.string().refine((site) => {
    try {
      return checkSite(site) === site;
    } catch {
      return false;
    }
  }),
  cookies: z.record(cookieNameSchema, cookieValueSchema),
  savedAt: utcTimestamp,
});

/** The code of a system error, or its name: never its message, which may hold a path. */
export function codeOf(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : error.name;
  }
  return "unknown";
}

function damaged(file: string): StudyError {
  return new StudyError(
    "not-signed-in",
    `the session file ${file} is damaged; ${LOGIN_HINT} again.`,
  );
}

/**
 * Reads the session. A missing or damaged file is "not signed in", with what to run. A file
 * that anyone but its owner can read or write is refused, because the cookies in it let
 * whoever has them into the site. The checks are made on the open file, so that the file
 * cannot change between the check and the read. No message holds a cookie or a line of the
 * file.
 */
export async function readSession(file: string): Promise<Session> {
  let text: string;
  try {
    const handle = await open(file, "r");
    try {
      const info = await handle.stat();
      if ((info.mode & 0o077) !== 0) {
        throw new StudyError(
          "local-file",
          `the session file ${file} can be read or changed by other users (mode ${(info.mode & 0o777).toString(8)}), so it is not used. Run \`chmod 600 ${file}\`, or ${LOGIN_HINT} again.`,
        );
      }
      if (
        typeof process.getuid === "function" &&
        info.uid !== process.getuid()
      ) {
        throw new StudyError(
          "local-file",
          `the session file ${file} belongs to another user, so it is not used. ${LOGIN_HINT} again.`,
        );
      }
      if (info.size > SESSION_MAX_BYTES) {
        throw damaged(file);
      }
      text = await handle.readFile("utf8");
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (error instanceof StudyError) {
      throw error;
    }
    if (codeOf(error) === "ENOENT") {
      throw new StudyError(
        "not-signed-in",
        `there is no session file at ${file}; ${LOGIN_HINT}.`,
      );
    }
    throw new StudyError(
      "local-file",
      `the session file ${file} could not be read (${codeOf(error)}).`,
    );
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw damaged(file);
  }
  const parsed = sessionSchema.safeParse(value);
  if (!parsed.success) {
    throw damaged(file);
  }
  return parsed.data;
}

/**
 * Writes the session so that only its owner can read it: the folder is made with mode 0700
 * when it is missing, the text goes to a temporary file with mode 0600 next to the session
 * file, and the temporary file is renamed over it. The old file is whole until the rename,
 * and the temporary file is removed when anything fails.
 */
export async function writeSession(
  file: string,
  session: Session,
): Promise<void> {
  checkSite(session.site);
  const checked = sessionSchema.safeParse(session);
  if (!checked.success) {
    throw new StudyError(
      "local-file",
      "the session to save has a cookie that is not safe to send, so nothing was saved.",
    );
  }
  const temporary = `${file}.${String(process.pid)}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    const handle = await open(temporary, "wx", 0o600);
    try {
      await handle.writeFile(`${JSON.stringify(checked.data, null, 2)}\n`);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true });
    throw new StudyError(
      "local-file",
      `could not save the session file ${file} (${codeOf(error)}); nothing was changed.`,
    );
  }
}
