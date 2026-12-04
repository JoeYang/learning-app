import { describe, expect, it } from "vitest";
import { parseMultipart } from "./multipart";

const form = (boundary: string, ...parts: string[]): Buffer =>
  Buffer.from(
    `${parts.map((part) => `--${boundary}\r\n${part}\r\n`).join("")}--${boundary}--\r\n`,
  );

describe("parseMultipart", () => {
  it("reads the fields and the file, in order", () => {
    const body = form(
      "XyZ",
      'Content-Disposition: form-data; name="key"\r\n\r\nitems/a/1/deck.html',
      'Content-Disposition: form-data; name="file"; filename="deck.html"\r\nContent-Type: text/html\r\n\r\n<p>hi</p>',
    );
    const parts = parseMultipart(body, "multipart/form-data; boundary=XyZ");
    expect(
      parts.map((p) => [p.name, p.filename, p.content.toString()]),
    ).toEqual([
      ["key", undefined, "items/a/1/deck.html"],
      ["file", "deck.html", "<p>hi</p>"],
    ]);
  });

  it("keeps the bytes of a file exactly, line breaks and binary included", () => {
    const bytes = Buffer.from([0, 255, 13, 10, 13, 10, 45, 45, 1, 2, 3]);
    const body = Buffer.concat([
      Buffer.from(
        '--b\r\nContent-Disposition: form-data; name="file"; filename="a.mp3"\r\n\r\n',
      ),
      bytes,
      Buffer.from("\r\n--b--\r\n"),
    ]);
    const [part] = parseMultipart(body, "multipart/form-data; boundary=b");
    expect(part?.content.equals(bytes)).toBe(true);
  });

  it("reads a boundary in quotes", () => {
    const body = form(
      "q q",
      'Content-Disposition: form-data; name="a"\r\n\r\n1',
    );
    expect(
      parseMultipart(body, 'multipart/form-data; boundary="q q"')[0]?.name,
    ).toBe("a");
  });

  it("reads an empty file", () => {
    const body = form(
      "b",
      'Content-Disposition: form-data; name="file"; filename="x"\r\n\r\n',
    );
    const [part] = parseMultipart(body, "multipart/form-data; boundary=b");
    expect(part?.content.length).toBe(0);
  });

  it("gives no parts for a body with no boundary, or one that is cut short", () => {
    expect(parseMultipart(Buffer.from("x"), "text/plain")).toEqual([]);
    expect(
      parseMultipart(
        Buffer.from('--b\r\nContent-Disposition: form-data; name="a"\r\n\r\n1'),
        "multipart/form-data; boundary=b",
      ),
    ).toEqual([]);
  });
});
