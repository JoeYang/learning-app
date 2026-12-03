import { describe, expect, it } from "vitest";
import { scanHtml } from "./html-scan";

const outside = (line: number, what: string) =>
  `index.html:${String(line)}: ${what} is an outside URL. An item must work offline, so put the content inside the file or remove the link.`;

/** The messages for one entry file. Every problem is a `urls` problem. */
function scan(html: string): string[] {
  const problems = scanHtml(html, "index.html");
  expect(problems.every((p) => p.check === "urls")).toBe(true);
  return problems.map((p) => p.message);
}

describe("an item with nothing outside it", () => {
  it("passes plain html, scripts and styles", () => {
    expect(
      scan(`<!doctype html><html><head><style>body { color: red }</style></head>
<body><script>const data = "x"; let src = "y"; document.title = "z";</script>
<p>Text with a // double slash and a colon: here.</p></body></html>`),
    ).toEqual([]);
  });

  it("allows base64 text that holds two slashes", () => {
    expect(
      scan(`<audio src="data:audio/mpeg;base64,//uQxAAAAAA"></audio>
<script>const a = "//uQxAAAAAAAAAAAAA"; // a comment</script>`),
    ).toEqual([]);
  });

  it("allows the namespace addresses of inline svg and xhtml", () => {
    expect(
      scan(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"></svg>
<div xmlns="http://www.w3.org/1999/xhtml"></div>
<math xmlns="http://www.w3.org/1998/Math/MathML"></math>`),
    ).toEqual([]);
  });

  it("does not read a comment", () => {
    expect(
      scan(`<!-- see https://example.com
and <script src="https://cdn.x.com/a.js"></script> -->`),
    ).toEqual([]);
  });

  it("counts the lines of a comment, so a later address keeps its line", () => {
    expect(scan(`<!-- a\nb\nc -->\n<a href="https://x.com">x</a>`)).toEqual([
      outside(4, '"https://x.com"'),
    ]);
  });
});

describe("an outside URL", () => {
  it.each([
    [
      "an https address in a script",
      `<script>fetch("https://api.x.com/a")</script>`,
      "https://api.x.com/a",
    ],
    [
      "an http link",
      `<a href="http://example.com/page">x</a>`,
      "http://example.com/page",
    ],
    [
      "a web socket",
      `<script>new WebSocket('wss://live.x.com')</script>`,
      "wss://live.x.com",
    ],
    ["an ftp address", `<p>ftp://files.x.com/a</p>`, "ftp://files.x.com/a"],
    [
      "capital letters",
      `<IMG SRC="HTTPS://CDN.X.COM/A.PNG">`,
      "HTTPS://CDN.X.COM/A.PNG",
    ],
    [
      "a protocol-relative src",
      `<script src="//cdn.x.com/lib.js"></script>`,
      "//cdn.x.com/lib.js",
    ],
    [
      "a protocol-relative string",
      `<script>load('//cdn.x.com:8080/a')</script>`,
      "//cdn.x.com:8080/a",
    ],
    [
      "a protocol-relative css url",
      `<style>a { background: url(//img.x.com/a.png) }</style>`,
      "//img.x.com/a.png",
    ],
    [
      "a local server",
      `<script>fetch("//localhost:3000/a")</script>`,
      "//localhost:3000/a",
    ],
  ])("is refused: %s", (_name, html, url) => {
    expect(scan(html)).toEqual([outside(1, `"${url}"`)]);
  });

  it("is reported with its line", () => {
    expect(
      scan(`<p>one</p>\n<p>two</p>\n<img src="https://x.com/a.png">`),
    ).toEqual([outside(3, '"https://x.com/a.png"')]);
  });

  it("reports each address, in order, with its own line", () => {
    expect(
      scan(
        `<script>\nfetch("https://a.com");\n</script>\n<a href="http://b.com">b</a>`,
      ),
    ).toEqual([outside(2, '"https://a.com"'), outside(4, '"http://b.com"')]);
  });

  it("shortens a long address in the message", () => {
    const [message] = scan(`<a href="https://x.com/${"a".repeat(300)}">x</a>`);
    expect(message?.length).toBeLessThan(300);
    expect(message).toContain("https://x.com/aaa");
    expect(message).toContain("…");
  });

  it("stops listing after 20 and says how many more", () => {
    const html = Array.from(
      { length: 23 },
      (_, i) => `<a href="https://x.com/${String(i)}">x</a>`,
    ).join("\n");
    const messages = scan(html);
    expect(messages).toHaveLength(21);
    expect(messages[0]).toBe(outside(1, '"https://x.com/0"'));
    expect(messages[20]).toBe(
      "index.html: 3 more problems of this kind are not listed.",
    );
  });

  it("does not hang on an unclosed comment", () => {
    expect(scan(`<!-- never closed https://x.com`)).toEqual([]);
  });
});
