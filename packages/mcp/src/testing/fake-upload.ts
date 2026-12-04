import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { ITEM_MAX_BYTES } from "@joes-learning-app/schema";
import { act, type Reaction } from "./fake-http";
import type { FakeStore } from "./fake-store";
import { parseMultipart } from "./multipart";

/*
 * A stand-in for the S3 form that a publish hands out: a second server, on its own port, so
 * that a test can see that nothing of the site's login is sent to it. It takes a
 * `multipart/form-data` POST, checks the fields against the form that the publish gave and the
 * file against the rules of the policy, and answers as S3 does: 204, or an XML error.
 */

/** One POST that the server took in. */
export interface RecordedUpload {
  readonly headers: IncomingHttpHeaders;
  /** The text fields, in the order they came. */
  readonly fields: readonly (readonly [string, string])[];
  /** The file part: its field name, its file name and its bytes, or undefined when it had none. */
  readonly file:
    | { readonly field: string; readonly name: string; readonly bytes: Buffer }
    | undefined;
  /** Whether the file was the last part, as S3 requires. */
  readonly fileIsLast: boolean;
}

export class FakeUploads {
  /** Every POST that came, also the refused ones. */
  readonly received: RecordedUpload[] = [];
  /** When set, a POST gets this answer in place of the real one. */
  fault: Reaction | { xmlError: string; status: number } | undefined;

  private server: Server | undefined;
  private port = 0;

  constructor(private readonly store: FakeStore) {}

  /** The address of the form, such as `http://127.0.0.1:41234/upload`. */
  get url(): string {
    return `http://127.0.0.1:${String(this.port)}/upload`;
  }

  async start(): Promise<void> {
    const server = createServer((req, res) => {
      // No socket is kept for a next request: see `FakeApi.makeServer`.
      res.setHeader("connection", "close");
      void this.handle(req, res);
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        resolve();
      });
    });
    this.server = server;
    this.port = (server.address() as AddressInfo).port;
  }

  async stop(): Promise<void> {
    const server = this.server;
    if (server === undefined) {
      return;
    }
    server.closeAllConnections();
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  }

  private async handle(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const upload = await parse(req);
    this.received.push(upload);
    const fault = this.fault;
    if (fault !== undefined) {
      if (typeof fault === "object" && "xmlError" in fault) {
        xmlError(res, fault.status, fault.xmlError);
      } else {
        act(fault, req, res);
      }
      return;
    }
    const refusal = this.check(upload);
    if (refusal !== undefined) {
      xmlError(res, 403, refusal);
      return;
    }
    res.writeHead(204);
    res.end();
  }

  /** The code of the S3 error for an upload that breaks the form, or undefined when it is good. */
  private check(upload: RecordedUpload): string | undefined {
    const sent = Object.fromEntries(upload.fields);
    // The key is `items/<id>/<version>/<entry>`.
    const [, id = "", version = ""] = (sent.key ?? "").split("/");
    const pending = this.store.pending.get(`${id}/${version}`);
    if (pending === undefined || pending.fields === null) {
      return "AccessDenied";
    }
    const same = (a: object, b: object): boolean =>
      JSON.stringify(Object.entries(a).sort()) ===
      JSON.stringify(Object.entries(b).sort());
    if (!same(sent, pending.fields)) {
      return "InvalidPolicy";
    }
    const file = upload.file;
    if (file?.field !== "file" || !upload.fileIsLast) {
      return "InvalidArgument";
    }
    if (file.bytes.length < 1) {
      return "EntityTooSmall";
    }
    if (file.bytes.length > ITEM_MAX_BYTES) {
      return "EntityTooLarge";
    }
    pending.uploadedBytes = file.bytes.length;
    return undefined;
  }
}

function xmlError(res: ServerResponse, status: number, code: string): void {
  res.writeHead(status, { "content-type": "application/xml" });
  res.end(
    `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>refused</Message></Error>`,
  );
}

async function parse(req: IncomingMessage): Promise<RecordedUpload> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  const parts = parseMultipart(
    Buffer.concat(chunks),
    req.headers["content-type"] ?? "",
  );
  const fields: [string, string][] = [];
  let file: RecordedUpload["file"];
  let lastWasFile = false;
  for (const part of parts) {
    if (part.filename === undefined) {
      fields.push([part.name, part.content.toString("utf8")]);
      lastWasFile = false;
    } else {
      file = { field: part.name, name: part.filename, bytes: part.content };
      lastWasFile = true;
    }
  }
  return {
    headers: req.headers,
    fields,
    file,
    fileIsLast: file !== undefined && lastWasFile,
  };
}
