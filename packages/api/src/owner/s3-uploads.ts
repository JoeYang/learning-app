import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type GetObjectCommandOutput,
  type HeadObjectCommandOutput,
  type PutObjectCommandOutput,
  type S3Client,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import {
  ITEM_MAX_BYTES,
  MANIFEST_MAX_BYTES,
  type Manifest,
} from "@joes-learning-app/schema";
import {
  UPLOAD_EXPIRES_SECONDS,
  UploadError,
  contentTypeOf,
  type ItemFile,
  type StoredFile,
  type UploadForm,
  type Uploads,
} from "./ports";

/**
 * The part of the S3 client that publishing uses. The real `S3Client` fits it, and so
 * does a fake in a test.
 */
export interface ObjectsClient {
  send(command: PutObjectCommand): Promise<PutObjectCommandOutput>;
  send(command: GetObjectCommand): Promise<GetObjectCommandOutput>;
  send(command: HeadObjectCommand): Promise<HeadObjectCommandOutput>;
}

/** What makes a signed POST form for one object: S3's own `createPresignedPost`, or a fake. */
export type PresignPost = (options: {
  Bucket: string;
  Key: string;
  Conditions: (
    ["content-length-range", number, number] | ["eq", string, string]
  )[];
  Fields: Record<string, string>;
  Expires: number;
}) => Promise<{ url: string; fields: Record<string, string> }>;

/** Signs forms with the keys of this client, which on Lambda are the role's. Nothing is sent to S3. */
export function presignWith(client: S3Client): PresignPost {
  return (options) => createPresignedPost(client, options);
}

const idShape = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const fileShape = /^[a-z0-9][a-z0-9_-]*\.[a-z0-9]{1,5}$/;

/** `items/<id>/<version>/<file>`. A part that is not what the manifest rules allow is a bug of the caller. */
function keyOf({ id, version, file }: ItemFile): string {
  if (
    !idShape.test(id) ||
    id.length > 64 ||
    !Number.isInteger(version) ||
    version < 1 ||
    !fileShape.test(file)
  ) {
    throw new RangeError("not a place of a file of an item");
  }
  return `items/${id}/${String(version)}/${file}`;
}

/** What an UploadError says of a fault: its kind, never its own words, which can name the bucket or the account. */
function fault(error: unknown): UploadError {
  const kind = error instanceof Error ? error.name : "an error";
  return new UploadError(`S3 did not answer: ${kind}`, { cause: error });
}

/** The HTTP status that S3 answered, when the fault is one of its answers. */
function statusOf(error: unknown): number | undefined {
  const meta = (error as { $metadata?: { httpStatusCode?: number } } | null)
    ?.$metadata;
  return meta?.httpStatusCode;
}

/**
 * The files of an item on S3, in the one private bucket, under `items/<id>/<version>/`
 * (infra/edge.tf serves them, behind the gate). Every call names exactly one key.
 *
 * S3 answers a read of an object that is not there with 404 for a caller that may list
 * the bucket and 403 for one that may not. The Lambda's role may not (it has `GetObject`
 * and `PutObject` on `items/*` and nothing else), so a 403 on a read is read as "missing",
 * and logged: if every confirm says the upload is missing, the role's `s3:GetObject` is
 * what to check (deploy.md). Any other fault is an UploadError.
 */
export class S3Uploads implements Uploads {
  constructor(
    private readonly client: ObjectsClient,
    private readonly presign: PresignPost,
    private readonly bucket: string,
    private readonly log: (message: string, error: unknown) => void = (
      message,
      error,
    ) => {
      console.error(message, error);
    },
  ) {}

  async writeManifest(manifest: Manifest): Promise<void> {
    const key = keyOf({
      id: manifest.id,
      version: manifest.version,
      file: "manifest.json",
    });
    const text = JSON.stringify(manifest);
    if (Buffer.byteLength(text, "utf8") > MANIFEST_MAX_BYTES) {
      throw new UploadError("the manifest is larger than a manifest may be");
    }
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: text,
          ContentType: "application/json",
        }),
      );
    } catch (error) {
      throw fault(error);
    }
  }

  async readManifest(id: string, version: number): Promise<string | undefined> {
    const key = keyOf({ id, version, file: "manifest.json" });
    let out: GetObjectCommandOutput;
    try {
      out = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (error) {
      if (this.isMissing(error, key)) {
        return undefined;
      }
      throw fault(error);
    }
    if ((out.ContentLength ?? 0) > MANIFEST_MAX_BYTES) {
      throw new UploadError(
        "the manifest on S3 is larger than a manifest may be",
      );
    }
    try {
      const text = await out.Body?.transformToString("utf-8");
      if (text === undefined) {
        throw new Error("S3 gave no body");
      }
      if (Buffer.byteLength(text, "utf8") > MANIFEST_MAX_BYTES) {
        throw new UploadError(
          "the manifest on S3 is larger than a manifest may be",
        );
      }
      return text;
    } catch (error) {
      throw error instanceof UploadError ? error : fault(error);
    }
  }

  async presignEntry(file: ItemFile): Promise<UploadForm> {
    const key = keyOf(file);
    const contentType = contentTypeOf(file.file);
    if (contentType === undefined) {
      throw new RangeError("not the name of an entry file");
    }
    try {
      const form = await this.presign({
        Bucket: this.bucket,
        Key: key,
        // The file must be 1 byte to the cap, of this one type. The key and the bucket
        // are signed in by the presigner, as exact matches.
        Conditions: [
          ["content-length-range", 1, ITEM_MAX_BYTES],
          ["eq", "$Content-Type", contentType],
        ],
        Fields: { "Content-Type": contentType },
        Expires: UPLOAD_EXPIRES_SECONDS,
      });
      return { ...form, expiresAt: expiryOf(form.fields.Policy) };
    } catch (error) {
      throw fault(error);
    }
  }

  async headEntry(file: ItemFile): Promise<StoredFile | undefined> {
    const key = keyOf(file);
    let out: HeadObjectCommandOutput;
    try {
      out = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (error) {
      if (this.isMissing(error, key)) {
        return undefined;
      }
      throw fault(error);
    }
    const size = out.ContentLength;
    if (size === undefined || !Number.isInteger(size) || size < 0) {
      throw new UploadError("S3 gave no size for the file");
    }
    return { size, contentType: out.ContentType ?? "" };
  }

  /** Whether a fault of a read says that the object is not there: 404, or the 403 that S3 gives a caller that may not list. */
  private isMissing(error: unknown, key: string): boolean {
    const status = statusOf(error);
    if (status === 404) {
      return true;
    }
    if (status === 403) {
      this.log(
        `S3 answered 403 for ${key}: read as missing; if every upload is missing, check the role's s3:GetObject`,
        error,
      );
      return true;
    }
    return false;
  }
}

/** When a form stops working: the expiry that is signed into its policy, as a UTC time. */
function expiryOf(policy: string | undefined): string {
  const text = Buffer.from(policy ?? "", "base64").toString("utf8");
  const { expiration } = JSON.parse(text) as { expiration?: unknown };
  if (typeof expiration !== "string" || Number.isNaN(Date.parse(expiration))) {
    throw new Error("the form's policy has no expiry");
  }
  return new Date(expiration).toISOString();
}
