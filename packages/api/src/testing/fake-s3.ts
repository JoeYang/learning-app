import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3ServiceException,
  type GetObjectCommandOutput,
  type HeadObjectCommandOutput,
  type PutObjectCommandOutput,
} from "@aws-sdk/client-s3";

/** One stored object. */
export interface StoredObject {
  body: Buffer;
  contentType: string | undefined;
}

function failure(
  name: string,
  status: number,
  message: string,
): S3ServiceException {
  return new S3ServiceException({
    name,
    $fault: status >= 500 ? "server" : "client",
    $metadata: { httpStatusCode: status },
    message,
  });
}

/** The form that S3 is posted: the address, and the fields to send before the file. */
export interface FormToPost {
  readonly url: string;
  readonly fields: Readonly<Record<string, string>>;
}

/**
 * An S3 bucket in memory: the three calls that publishing makes, and the POST of a form,
 * which checks the form's policy as S3 does (the key, the size, the type, the expiry).
 * It answers 403 for an object that is not there, as S3 does for a caller that may not
 * list the bucket, which is what this Lambda's role is; `missingIs = 404` answers as it
 * does for a caller that may. For tests only.
 */
export class FakeS3 {
  constructor(private readonly bucket: string) {}

  readonly objects = new Map<string, StoredObject>();
  /** The name of every command that arrived, in order, failed ones included. */
  readonly sent: string[] = [];
  /** While true, every call fails as S3 does when it is down. */
  down = false;
  /** While set, every call fails with this. */
  failWith: unknown;
  /** The names of the commands that fail as S3 does when it is down, while the others work. */
  readonly failing = new Set<string>();
  /** How S3 answers a read of an object that is not there. */
  missingIs: 403 | 404 = 403;

  send(command: PutObjectCommand): Promise<PutObjectCommandOutput>;
  send(command: GetObjectCommand): Promise<GetObjectCommandOutput>;
  send(command: HeadObjectCommand): Promise<HeadObjectCommandOutput>;
  async send(
    command: PutObjectCommand | GetObjectCommand | HeadObjectCommand,
  ): Promise<unknown> {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    this.sent.push(command.constructor.name);
    this.arrive(command.constructor.name);
    if (command.input.Bucket !== this.bucket) {
      throw failure("NoSuchBucket", 404, "The specified bucket does not exist");
    }
    const key = command.input.Key ?? "";
    if (command instanceof PutObjectCommand) {
      const body = command.input.Body;
      this.objects.set(key, {
        body:
          typeof body === "string"
            ? Buffer.from(body, "utf8")
            : Buffer.from(body as Uint8Array),
        contentType: command.input.ContentType,
      });
      return { $metadata: { httpStatusCode: 200 } };
    }
    const found = this.objects.get(key);
    if (found === undefined) {
      throw command instanceof GetObjectCommand
        ? this.missing("NoSuchKey", "AccessDenied")
        : this.missing("NotFound", "Forbidden");
    }
    const meta = {
      $metadata: { httpStatusCode: 200 },
      ContentLength: found.body.length,
      ...(found.contentType === undefined
        ? {}
        : { ContentType: found.contentType }),
    };
    if (command instanceof HeadObjectCommand) {
      return meta;
    }
    return {
      ...meta,
      Body: {
        transformToString: () => Promise.resolve(found.body.toString("utf8")),
        transformToByteArray: () => Promise.resolve(new Uint8Array(found.body)),
      },
    };
  }

  /**
   * What posting a form with a file does: S3 checks the policy that the form carries
   * against what was posted, and stores the file under the form's key with the form's
   * Content-Type. A form that does not hold is refused as S3 refuses it, and nothing is stored.
   */
  postForm(form: FormToPost, bytes: Buffer, at: Date): void {
    const fail = (name: string, status: number, why: string): never => {
      throw failure(name, status, why);
    };
    const fields = form.fields;
    if (!form.url.includes(this.bucket)) {
      fail("NoSuchBucket", 404, "the form is for another bucket");
    }
    const policy = JSON.parse(
      Buffer.from(fields.Policy ?? "", "base64").toString("utf8"),
    ) as { expiration: string; conditions: unknown[] };
    if (Date.parse(policy.expiration) <= at.getTime()) {
      fail("AccessDenied", 403, "Invalid according to Policy: Policy expired");
    }
    if ((fields["X-Amz-Signature"] ?? "") === "") {
      fail("AccessDenied", 403, "the form has no signature");
    }
    for (const condition of policy.conditions) {
      if (Array.isArray(condition)) {
        const [operator] = condition as [string];
        if (operator === "content-length-range") {
          const [, least, most] = condition as [string, number, number];
          if (bytes.length < least || bytes.length > most) {
            fail(
              bytes.length > most ? "EntityTooLarge" : "EntityTooSmall",
              400,
              "Your proposed upload is outside the size the policy allows",
            );
          }
        } else {
          const [, name, value] = condition as [string, string, string];
          const sent = fields[name.replace(/^\$/, "")] ?? "";
          const holds =
            operator === "eq"
              ? sent === value
              : operator === "starts-with" && sent.startsWith(value);
          if (!holds) {
            fail("AccessDenied", 403, `Policy condition failed on ${name}`);
          }
        }
      } else {
        for (const [name, value] of Object.entries(
          condition as Record<string, string>,
        )) {
          if (fields[name] !== value) {
            fail("AccessDenied", 403, `Policy condition failed on ${name}`);
          }
        }
      }
    }
    this.objects.set(fields.key ?? "", {
      body: Buffer.from(bytes),
      contentType: fields["Content-Type"],
    });
  }

  private arrive(command: string): void {
    if (this.failWith !== undefined) {
      // A fault that is not an Error object is one of the cases under test.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw this.failWith;
    }
    if (this.down || this.failing.has(command)) {
      throw failure(
        "ServiceUnavailable",
        503,
        "Please reduce your request rate",
      );
    }
  }

  private missing(onNotFound: string, onForbidden: string): S3ServiceException {
    return this.missingIs === 404
      ? failure(onNotFound, 404, "The specified key does not exist")
      : failure(onForbidden, 403, "Access Denied");
  }
}
