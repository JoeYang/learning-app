import { realpath } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { ITEM_MAX_BYTES } from "@joes-learning-app/schema";
import { errorForFault } from "./client-errors";
import { readRegularFile } from "./safe-read";
import { codeOf } from "./session";
import { isLoopbackUrl } from "./site";
import { StudyError, UPLOAD_TIMEOUT_MS } from "./types";

/** The form that a publish hands out for one upload to S3. */
export interface UploadForm {
  readonly url: string;
  readonly fields: Readonly<Record<string, string>>;
}

export interface UploadOptions {
  readonly form: UploadForm;
  /** The real path of the item folder. */
  readonly folder: string;
  /** The bare name of the entry file, from the manifest. */
  readonly entry: string;
  /** The time the upload may take. Default: `UPLOAD_TIMEOUT_MS`. */
  readonly timeoutMs?: number;
  /** `fetch`, unless a test gives its own. */
  readonly fetch?: typeof fetch;
}

/** The address to post to, when it is https, or http on this machine. Never repeats the address. */
function checkFormUrl(text: string): URL {
  const refuse = (): never => {
    throw new StudyError(
      "unexpected",
      "the API gave an upload address that is not https, so the file was not uploaded.",
    );
  };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return refuse();
  }
  if (url.username !== "" || url.password !== "") {
    return refuse();
  }
  const secure =
    url.protocol === "https:" ||
    (url.protocol === "http:" && isLoopbackUrl(text));
  return secure ? url : refuse();
}

/** The bytes of the entry file, from the folder only: not a link out of it, not empty, not over the cap. */
async function readEntry(
  folder: string,
  entry: string,
): Promise<Buffer<ArrayBuffer>> {
  if (entry === "" || entry !== basename(entry) || entry.includes("\\")) {
    throw new StudyError(
      "rejected",
      "the entry file must be a bare file name in the item folder.",
    );
  }
  let real: string;
  try {
    real = await realpath(join(folder, entry));
  } catch (error) {
    if (codeOf(error) === "ENOENT") {
      throw new StudyError(
        "not-found",
        `the entry file ${entry} is missing from the item folder.`,
      );
    }
    throw new StudyError(
      "local-file",
      `the entry file ${entry} could not be read (${codeOf(error)}).`,
    );
  }
  if (dirname(real) !== folder) {
    throw new StudyError(
      "rejected",
      `the entry file ${entry} is a link that leaves the folder, so it was not uploaded.`,
    );
  }
  // `real` has no link in it, and it is opened without following one, so a file that is swapped
  // for a link after the check above is refused, and the size is the one of the open file.
  const { bytes } = await readRegularFile({
    file: real,
    what: `the entry file ${entry}`,
    maxBytes: ITEM_MAX_BYTES,
    limit: "25 MiB",
  });
  if (bytes.length < 1) {
    throw new StudyError("rejected", `the entry file ${entry} is empty.`);
  }
  return bytes;
}

/** The `<Code>` of an S3 error answer, such as `AccessDenied`; undefined when there is none. */
const codeOfXml = (text: string): string | undefined =>
  /<Code>([A-Za-z]{1,40})<\/Code>/.exec(text)?.[1];

/**
 * Uploads the entry file of an item with the form that a publish gave: every field of the form,
 * then the file as the last field, in a `multipart/form-data` POST. It carries nothing of the
 * login: no cookie, no owner token, no Origin, and no header of its own. It never follows a
 * redirect. The form's fields and address are never repeated in a message. Answers the number
 * of bytes that were sent.
 */
export async function uploadEntry(options: UploadOptions): Promise<number> {
  const target = checkFormUrl(options.form.url);
  const bytes = await readEntry(options.folder, options.entry);
  const data = new FormData();
  for (const [name, value] of Object.entries(options.form.fields)) {
    data.append(name, value);
  }
  data.append("file", new Blob([bytes]), options.entry);
  const timeoutMs = options.timeoutMs ?? UPLOAD_TIMEOUT_MS;
  const send = options.fetch ?? fetch;

  let response: Response;
  let text: string;
  try {
    response = await send(target, {
      method: "POST",
      body: data,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    text = response.ok ? "" : await response.text();
  } catch (error) {
    throw errorForFault(error, timeoutMs);
  }
  if (response.ok) {
    return bytes.length;
  }
  const code = codeOfXml(text);
  const what = `S3 refused the upload (${String(response.status)}${code === undefined ? "" : ` ${code}`})`;
  if (response.status >= 500) {
    throw new StudyError("unavailable", `${what}. Try again in a moment.`, {
      status: response.status,
    });
  }
  if (response.status >= 300 && response.status < 400) {
    throw new StudyError(
      "unexpected",
      `S3 answered the upload with a redirect (${String(response.status)}), which is not followed.`,
      { status: response.status },
    );
  }
  throw new StudyError(
    "rejected",
    `${what}. The form is good for 10 minutes and for one file: publish again to get a new one.`,
    { status: response.status },
  );
}
