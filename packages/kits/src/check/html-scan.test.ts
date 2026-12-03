import { describe, expect, it } from "vitest";
import { scanHtml } from "./html-scan";

const outside = (line: number, what: string) =>
  `index.html:${String(line)}: ${what} is an outside URL. An item must work offline, so put the content inside the file or remove the link.`;

const another = (line: number, what: string) =>
  `index.html:${String(line)}: ${what} points at another file. An item is one file, so put the content inside it (an image or a sound can be a data: URL).`;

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

  it("allows data:, blob: and #fragment values, in any case", () => {
    expect(
      scan(`<img src="data:image/png;base64,AAAA"><audio src='BLOB:abc'></audio>
<a href="#top">top</a><a href=" #x">x</a><form action="#"></form>
<svg><use xlink:href="#a"/><use href="#b"/></svg>
<img srcset="data:image/png;base64,AAAA 1x, data:image/png;base64,BBBB 2x">
<style>.a { background: url(data:image/png;base64,AAAA) } .b { background: url("blob:x") }</style>
<div style="background:url('data:image/gif;base64,R0lG')"></div>`),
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

  it("does not take a data attribute, a variable or a comment for a link", () => {
    expect(
      scan(`<div data-src="a.png" x-data="b" data="c"></div>
<!-- <img src="old.png"> see https://example.com -->
<script>const href = "next"; var action = "go";</script>`),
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

describe("the one-file rule", () => {
  it.each([
    ["an image", `<img src="img/a.png">`, `<img src="img/a.png">`],
    [
      "a stylesheet",
      `<link rel="stylesheet" href="style.css">`,
      `<link href="style.css">`,
    ],
    ["a script", `<script src='app.js'></script>`, `<script src="app.js">`],
    ["an unquoted value", `<img src=a.png>`, `<img src="a.png">`],
    ["a poster", `<video poster="p.jpg"></video>`, `<video poster="p.jpg">`],
    ["a form action", `<form action="/save"></form>`, `<form action="/save">`],
    [
      "a form button action",
      `<button formaction="save.html">x</button>`,
      `<button formaction="save.html">`,
    ],
    ["an object", `<object data="a.swf"></object>`, `<object data="a.swf">`],
    ["a link", `<a href="page2.html">next</a>`, `<a href="page2.html">`],
    ["a link to nothing", `<a href="">x</a>`, `<a href="">`],
    [
      "a mailto link",
      `<a href="mailto:a@b.c">x</a>`,
      `<a href="mailto:a@b.c">`,
    ],
    ["a capital attribute", `<IMG SRC="a.png">`, `<img src="a.png">`],
    [
      "an svg link",
      `<use xlink:href="sprites.svg#a"/>`,
      `<use xlink:href="sprites.svg#a">`,
    ],
  ])("refuses %s", (_name, html, what) => {
    expect(scan(html)).toEqual([another(1, what)]);
  });

  it("refuses each address in a srcset, and reads a data: address with commas", () => {
    expect(
      scan(
        `<img srcset="a.png 1x, data:image/png;base64,AAAA 2x, b.png 3x,c.png">`,
      ),
    ).toEqual([
      another(1, `<img srcset="a.png">`),
      another(1, `<img srcset="b.png">`),
      another(1, `<img srcset="c.png">`),
    ]);
  });

  it("refuses css url() and @import, in a style element and in a style attribute", () => {
    expect(
      scan(`<style>
a { background: url(bg.png) }
b { background: URL( "bg2.png" ) }
@import "x.css";
@import url('y.css');
</style>
<div style="background: url('z.png')"></div>`),
    ).toEqual([
      another(2, 'url("bg.png") in CSS'),
      another(3, 'url("bg2.png") in CSS'),
      another(4, '@import "x.css" in CSS'),
      another(5, 'url("y.css") in CSS'),
      another(7, 'url("z.png") in CSS'),
    ]);
  });

  it("finds a tag after a script that holds a tag, and a value with a >", () => {
    expect(
      scan(
        `<script>document.write("<p>");</script><img alt="a > b" src="a.png">`,
      ),
    ).toEqual([another(1, `<img src="a.png">`)]);
  });

  it("does not hang on an unclosed tag, quote, comment or script", () => {
    expect(() => scan(`<img src="a.png`)).not.toThrow();
    expect(() => scan(`<a href='x`)).not.toThrow();
    expect(() => scan(`<!-- never closed <img src="a.png">`)).not.toThrow();
    expect(() => scan(`<script>var a = 1;`)).not.toThrow();
    expect(() => scan(`<style>a { b: url(`)).not.toThrow();
  });
});

describe("a large entry file", () => {
  it("is scanned in one pass", () => {
    const payload = "A".repeat(10 * 1024 * 1024);
    const html =
      `<img src="data:image/png;base64,${payload}">` +
      "<p>x</p>\n".repeat(50_000);
    const started = performance.now();
    expect(scan(html)).toEqual([]);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
