import type { Manifest } from "@joes-learning-app/schema";

/**
 * The files of an item could not be written to or read from S3: it is down, a call timed
 * out, access is refused, or an answer made no sense. A missing object is not one: the
 * adapter says "missing". A caller that gets one may try again.
 */
export class UploadError extends Error {
  override name = "UploadError";
}

/** Text could not be turned into speech: Polly is down, throttled, slow or refused the call. */
export class SpeechError extends Error {
  override name = "SpeechError";
}

/** How long an upload form works, in seconds. The answer says when it stops. */
export const UPLOAD_EXPIRES_SECONDS = 600;

/** The place of one file of an item: `items/<id>/<version>/<file>`. */
export interface ItemFile {
  readonly id: string;
  readonly version: number;
  readonly file: string;
}

/** A short-lived form for one POST of one file to S3. */
export interface UploadForm {
  readonly url: string;
  readonly fields: Readonly<Record<string, string>>;
  /** When the form stops working, as a UTC time. */
  readonly expiresAt: string;
}

/** What S3 says of a stored file. */
export interface StoredFile {
  readonly size: number;
  readonly contentType: string;
}

/** The Content-Type that an entry file is stored with, by its extension. */
const contentTypes: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
};

/** The Content-Type for an entry file name, or undefined for an extension that is not an entry's. */
export function contentTypeOf(file: string): string | undefined {
  const dot = file.lastIndexOf(".");
  return dot < 0 ? undefined : contentTypes[file.slice(dot).toLowerCase()];
}

/**
 * The part of S3 that publishing uses. It knows the layout `items/<id>/<version>/<file>`
 * and nothing about what a manifest means. A missing object is `undefined`; any other
 * fault is an UploadError. S3 answers 403, not 404, for an object that is not there when
 * the caller may not list the bucket, as this role may not, so a 403 is read as missing.
 */
export interface Uploads {
  /** Writes `items/<id>/<version>/manifest.json`. */
  writeManifest(manifest: Manifest): Promise<void>;
  /** The text of `items/<id>/<version>/manifest.json`, or undefined. A file over the size cap is refused. */
  readManifest(id: string, version: number): Promise<string | undefined>;
  /**
   * A form to upload exactly this file, with a size cap and a fixed Content-Type, valid
   * for 10 minutes. The form's `expiresAt` is the expiry that is signed into it.
   */
  presignEntry(file: ItemFile): Promise<UploadForm>;
  /** The size and Content-Type of the file, or undefined when it is not there. */
  headEntry(file: ItemFile): Promise<StoredFile | undefined>;
}

/** The part of Amazon Polly that speech uses: text in, MP3 bytes out. */
export interface Speech {
  /** Speaks `text` in the voice. Answers the bytes of an MP3. */
  synthesize(text: string, voice: string): Promise<Uint8Array>;
}
