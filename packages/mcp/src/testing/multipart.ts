/** One part of a `multipart/form-data` body. */
export interface Part {
  readonly name: string;
  /** The file name, when the part is a file. */
  readonly filename: string | undefined;
  readonly content: Buffer;
}

const CRLF = Buffer.from("\r\n");
const HEADER_END = Buffer.from("\r\n\r\n");

/**
 * Reads a `multipart/form-data` body into its parts, in order. It is the small parser that the
 * fake upload form needs; `Response.formData()` is deprecated for a server, so it is not used.
 * A body that does not follow the format gives no parts.
 */
export function parseMultipart(body: Buffer, contentType: string): Part[] {
  const boundary = /boundary=(?:"([^"]+)"|([^;\s]+))/.exec(contentType);
  const token = boundary?.[1] ?? boundary?.[2];
  if (token === undefined) {
    return [];
  }
  const delimiter = Buffer.from(`--${token}`);
  const parts: Part[] = [];
  let at = body.indexOf(delimiter);
  while (at >= 0) {
    const start = at + delimiter.length;
    if (body.subarray(start, start + 2).toString() === "--") {
      break;
    }
    const next = body.indexOf(delimiter, start);
    if (next < 0) {
      return parts;
    }
    // The part runs from after the line break that follows the delimiter to before the one
    // that precedes the next.
    const part = body.subarray(start + CRLF.length, next - CRLF.length);
    const split = part.indexOf(HEADER_END);
    if (split >= 0) {
      const head = part.subarray(0, split).toString("utf8");
      const disposition = /^content-disposition:(.*)$/im.exec(head)?.[1] ?? "";
      const name = /\bname="([^"]*)"/.exec(disposition)?.[1];
      const filename = /\bfilename="([^"]*)"/.exec(disposition)?.[1];
      if (name !== undefined) {
        parts.push({
          name,
          filename,
          content: part.subarray(split + HEADER_END.length),
        });
      }
    }
    at = next;
  }
  return parts;
}
