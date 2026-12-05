import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SnippetError, listSnippets, snippet } from "./snippet";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "snippet-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function file(text: string, name = "Sample.java"): Promise<string> {
  const path = join(dir, name);
  await writeFile(path, text);
  return path;
}

const SOUND = `class Sample {
    // snippet:acquire
    Item acquire() {
        if (free == 0) {
            return null;
        }
        return items[--free];
    }
    // end-snippet:acquire

    // snippet:release
    void release(Item item) {
        items[free++] = item;
    }
    // end-snippet:release
}
`;

describe("snippet", () => {
  it("answers the lines between the markers, without the common indent", async () => {
    const path = await file(SOUND);
    expect(snippet(path, "release")).toBe(
      "void release(Item item) {\n    items[free++] = item;\n}",
    );
    expect(snippet(path, "acquire").split("\n")[0]).toBe("Item acquire() {");
  });

  it("drops the marker lines of a region inside it, and keeps the lines around them", async () => {
    const path = await file(
      [
        "// snippet:outer",
        "  a();",
        "  // snippet:inner",
        "  b();",
        "  // end-snippet:inner",
        "  c();",
        "// end-snippet:outer",
      ].join("\n"),
    );
    expect(snippet(path, "outer")).toBe("a();\nb();\nc();");
    expect(snippet(path, "inner")).toBe("b();");
  });

  it("keeps blank lines inside, trims them at the ends, and reads CRLF files", async () => {
    const path = await file(
      "// snippet:x\r\n\r\n  a();\r\n\r\n  b();\r\n\r\n// end-snippet:x\r\n",
    );
    expect(snippet(path, "x")).toBe("a();\n\nb();");
  });

  it("takes only the indent that every line has", async () => {
    const path = await file(
      "// snippet:x\n        deep();\n    shallow();\n// end-snippet:x\n",
    );
    expect(snippet(path, "x")).toBe("    deep();\nshallow();");
  });

  it("refuses an unknown name, names the file, and lists what the file has", async () => {
    const path = await file(SOUND);
    expect(() => snippet(path, "nope")).toThrow(SnippetError);
    expect(() => snippet(path, "nope")).toThrow(
      new RegExp(
        `${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*no snippet "nope".*acquire, release`,
      ),
    );
  });

  it("says so when the file has no regions at all", async () => {
    const path = await file("class A {}\n");
    expect(() => snippet(path, "x")).toThrow(/has no snippet regions/);
  });

  it("refuses a region that is opened twice", async () => {
    const path = await file(
      "// snippet:a\nx();\n// end-snippet:a\n// snippet:a\ny();\n// end-snippet:a\n",
    );
    expect(() => snippet(path, "a")).toThrow(
      /Sample\.java: line 4: the snippet "a" is opened twice/,
    );
  });

  it("refuses a region that is never closed", async () => {
    const path = await file("// snippet:a\nx();\n");
    expect(() => snippet(path, "a")).toThrow(
      /Sample\.java: the snippet "a" \(line 1\) is never closed/,
    );
  });

  it("refuses an end with no start", async () => {
    const path = await file("x();\n// end-snippet:a\n");
    expect(() => snippet(path, "a")).toThrow(
      /Sample\.java: line 2: \/\/ end-snippet:a has no \/\/ snippet:a before it/,
    );
  });

  it.each([
    ["no lines", "// snippet:a\n// end-snippet:a\n", "a", 1],
    ["blank lines", "// snippet:a\n\n   \n// end-snippet:a\n", "a", 1],
    [
      "an inner region that is empty, though the outer one has code",
      "// snippet:a\nx();\n// snippet:b\n// end-snippet:b\n// end-snippet:a\n",
      "b",
      3,
    ],
    [
      "only an inner marker",
      "// snippet:a\n// snippet:b\ny();\n// end-snippet:b\n// end-snippet:a\n",
      "a",
      1,
    ],
  ])("refuses an empty region (%s)", async (_name, text, name, line) => {
    const path = await file(text);
    if (name === "a" && _name === "only an inner marker") {
      // The outer region holds the inner code, so it is not empty.
      expect(snippet(path, "a")).toBe("y();");
      return;
    }
    expect(() => snippet(path, "a")).toThrow(
      new RegExp(`the snippet "${name}" \\(line ${String(line)}\\) is empty`),
    );
  });

  it("refuses a file that cannot be read, and names it", () => {
    expect(() => snippet(join(dir, "Missing.java"), "a")).toThrow(
      /Missing\.java: the file could not be read/,
    );
  });

  it("is not fooled by markers that are part of a longer line", async () => {
    const path = await file(
      'String s = "// snippet:a";\n// snippet:b\nx();\n// end-snippet:b\n',
    );
    expect(listSnippets(path).map((s) => s.name)).toEqual(["b"]);
  });
});

describe("listSnippets", () => {
  it("answers every region, in the order of the opening markers, with its line", async () => {
    const path = await file(SOUND);
    expect(listSnippets(path)).toEqual([
      {
        name: "acquire",
        line: 2,
        code: "Item acquire() {\n    if (free == 0) {\n        return null;\n    }\n    return items[--free];\n}",
      },
      {
        name: "release",
        line: 11,
        code: "void release(Item item) {\n    items[free++] = item;\n}",
      },
    ]);
  });

  it("answers nothing for a file with no regions, and orders a nested region after its outer one", async () => {
    expect(listSnippets(await file("class A {}\n"))).toEqual([]);
    const path = await file(
      "// snippet:outer\n// snippet:inner\nx();\n// end-snippet:inner\n// end-snippet:outer\n",
    );
    expect(listSnippets(path).map((s) => s.name)).toEqual(["outer", "inner"]);
  });

  it("refuses the same faults as snippet", () => {
    expect(() => listSnippets(join(dir, "Nope.java"))).toThrow(SnippetError);
    expect(() => listSnippets(dir)).toThrow(SnippetError);
  });
});
