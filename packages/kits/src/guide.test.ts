import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  BRIDGE_VERSION,
  ITEM_KINDS,
  ITEM_MAX_BYTES,
  KNOWN_BRIDGE_VERSIONS,
  LIMITS,
  MANIFEST_MAX_BYTES,
  SPEECH_MAX_CHARS,
  manifestSchema,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { bridgeClientScript } from "./bridge-client";
import {
  DEFAULT_MAX_CLICKS,
  DEFAULT_TIMEOUT_MS,
  IDLE_MS,
} from "./check/headless";
import { scanHtml } from "./check/html-scan";
import { checkManifest } from "./check/manifest-check";
import { checkMessage } from "./check/messages";
import { checkStatic } from "./check/static";
import type { CheckName, CheckProblem } from "./check/types";
import { MAX_WORDS } from "./deck/validate";
import { LISTEN_ENTRY } from "./listen/manifest";
import { ENV_NAMES } from "./owner/env";
import { templateFiles } from "./templates";

const docs = resolve(import.meta.dirname, "../../../docs");
const guide = readFileSync(resolve(docs, "content-format.md"), "utf8");

interface Block {
  lang: string;
  meta: string[];
  text: string;
}

/** The fenced code blocks of the guide, with the words after the language. */
function blocks(): Block[] {
  const found: Block[] = [];
  for (const m of guide.matchAll(/^```(\S*)[ \t]*(.*)\n([\s\S]*?)^```$/gm)) {
    found.push({
      lang: m[1] ?? "",
      meta: (m[2] ?? "").split(/\s+/).filter((w) => w !== ""),
      text: m[3] ?? "",
    });
  }
  return found;
}

/** The row of a markdown table that starts with this first cell. */
function row(first: string): string {
  const line = guide.split("\n").find((l) => l.startsWith(`| \`${first}\``));
  if (line === undefined) throw new Error(`no table row for ${first}`);
  return line;
}

describe("the worked examples are the templates", () => {
  const manifests = blocks().filter(
    (b) => b.lang === "json" && b.meta[0] === "manifest",
  );

  it("has one manifest for each kind", () => {
    expect(manifests.map((b) => b.meta[1]).sort()).toEqual(
      [...ITEM_KINDS].sort(),
    );
  });

  for (const kind of ITEM_KINDS) {
    it(`has a ${kind} manifest that the schema accepts, equal to the template's`, () => {
      const block = manifests.find((b) => b.meta[1] === kind);
      if (block === undefined) throw new Error(`no ${kind} manifest`);
      const example: unknown = JSON.parse(block.text);
      expect(manifestSchema.safeParse(example).success).toBe(true);
      const made = templateFiles(kind, `my-${kind}`)["manifest.json"];
      expect(example).toEqual(JSON.parse(String(made)));
    });
  }

  it("has an html entry equal to the template, with the bridge script where the comment is", () => {
    const block = blocks().find(
      (b) => b.lang === "text" && b.meta.join(" ") === "entry html",
    );
    if (block === undefined) throw new Error("no html entry");
    const entry = block.text.replace(
      "<!-- the bridge script: bridgeClientScript() -->",
      bridgeClientScript(),
    );
    expect(entry).toBe(String(templateFiles("html", "my-html")["index.html"]));
  });

  it("has deck excerpts that are in the template, character for character", () => {
    const excerpts = blocks().filter(
      (b) => b.lang === "text" && b.meta.join(" ") === "excerpt deck",
    );
    expect(excerpts.length).toBeGreaterThanOrEqual(3);
    const deck = String(templateFiles("deck", "my-deck")["index.html"]);
    for (const excerpt of excerpts) {
      expect(deck).toContain(excerpt.text.trimEnd());
    }
  });
});

describe("the guide states the numbers of the code", () => {
  const mib = (bytes: number) => `${String(bytes / (1024 * 1024))} MiB`;
  const kib = (bytes: number) => `${String(bytes / 1024)} KiB`;

  it("states the size limits", () => {
    expect(guide).toContain(
      `${String(ITEM_MAX_BYTES)} bytes (${mib(ITEM_MAX_BYTES)})`,
    );
    expect(guide).toContain(
      `${String(MANIFEST_MAX_BYTES)} bytes (${kib(MANIFEST_MAX_BYTES)})`,
    );
  });

  it("states the bridge version and the known versions", () => {
    expect(guide).toContain(`{ bridge: ${String(BRIDGE_VERSION)}, type,`);
    expect(guide).toContain(
      `The **bridge version** is ${String(BRIDGE_VERSION)}, and the known bridge versions are ${KNOWN_BRIDGE_VERSIONS.join(", ")}.`,
    );
  });

  it("states the limits of the manifest fields", () => {
    expect(row("id")).toContain(`${String(LIMITS.slug)} characters`);
    expect(row("title")).toContain(`${String(LIMITS.title)} characters`);
    expect(row("track")).toContain(`${String(LIMITS.track)} characters`);
    expect(row("entry")).toContain(`${String(LIMITS.entry)} characters`);
    expect(row("minutes")).toContain(
      `from ${String(LIMITS.minutesMin)} to ${String(LIMITS.minutesMax)}`,
    );
    expect(row("questions")).toContain(
      `1 to ${String(LIMITS.questionsMax)} questions`,
    );
  });

  it("states the limits of a question", () => {
    expect(row("prompt")).toContain(`${String(LIMITS.prompt)} characters`);
    expect(row("options")).toContain(
      `${String(LIMITS.optionsMin)} to ${String(LIMITS.optionsMax)} answers`,
    );
    expect(row("options")).toContain(`${String(LIMITS.option)} characters`);
    expect(row("why")).toContain(`${String(LIMITS.why)} characters`);
  });

  it("states the range of a choice", () => {
    expect(row("study.answer({ q, choice, correct, firstTry })")).toContain(
      `from 0 to ${String(LIMITS.optionsMax - 1)}`,
    );
  });

  it("states the caps of the click rule, and the two selectors", () => {
    expect(guide).toContain(`- ${String(DEFAULT_MAX_CLICKS)} clicks;`);
    expect(guide).toContain(
      `- ${String(IDLE_MS / 1000)} seconds in which nothing could be clicked`,
    );
    expect(guide).toContain(
      `- ${String(DEFAULT_TIMEOUT_MS / 1000)} seconds in all.`,
    );
    expect(guide).toContain("`[data-study-choice]`");
    expect(guide).toContain("`[data-study-next]`");
  });
});

describe("the guide covers every check and the commands", () => {
  const checks: Record<CheckName, true> = {
    folder: true,
    manifest: true,
    questions: true,
    files: true,
    entry: true,
    size: true,
    urls: true,
    bridge: true,
    done: true,
    runtime: true,
    browser: true,
    screen: true,
    topic: true,
    items: true,
  };

  for (const check of Object.keys(checks)) {
    it(`has a part for the ${check} check`, () => {
      expect(guide).toContain(`\n### \`${check}\`\n`);
    });
  }

  it("names both commands, and the three exit codes", () => {
    expect(guide).toContain("npm run new-item -- --kind");
    expect(guide).toContain("npm run check-item");
    expect(guide).toContain("The exit code is **0** for a pass, **1**");
    expect(guide).toContain("and **2** for a usage or environment error");
  });

  it("explains the one-file rule and its reason", () => {
    expect(guide).toContain("### Why one file");
    expect(guide).toContain('<iframe sandbox="allow-scripts">');
    expect(guide).toContain("`blob:` URL");
  });
});

describe("the messages that the guide quotes are the real ones", () => {
  /** [what the guide quotes, what the code makes] */
  const folder = async () =>
    (await checkStatic("/no/such/folder/for/the/guide")).problems;
  const questions = () =>
    checkManifest({
      id: "x",
      version: 1,
      title: "x",
      track: "x",
      minutes: 1,
      kind: "quiz",
      questions: [
        {
          id: "obs-3",
          prompt: "p",
          options: ["a", "b"],
          answer: 0,
          why: "w",
        },
        { id: "obs-4", prompt: "p", options: ["a", "b"], answer: 0 },
      ],
    }).problems;
  const bridge = (message: unknown, ids: string[] = []) => {
    const problems: CheckProblem[] = [];
    checkMessage(JSON.stringify(message), ids, (check, m) => {
      problems.push({ check, message: m });
    });
    return problems;
  };

  const quoted = (problems: CheckProblem[]) =>
    problems.map((p) => p.message).join("\n");

  it("quotes the folder message", async () => {
    const fragment =
      "does not exist. Give the path of an item folder, such as content/java-observer-1.";
    expect(guide).toContain(fragment);
    expect(quoted(await folder())).toContain(fragment);
  });

  it("quotes the question message", () => {
    const fragment =
      'manifest.json: question 2 ("obs-4") has no why. Add a "why": the reason that is shown after the answer.';
    expect(guide).toContain(fragment);
    expect(quoted(questions())).toContain(fragment);
  });

  it("quotes the bridge messages", () => {
    const version = 'a "done" message has bridge version 2';
    expect(guide).toContain(version);
    expect(quoted(bridge({ bridge: 2, type: "done" }))).toContain(version);
    const malformed = "at: must not be greater than of";
    expect(guide).toContain(malformed);
    expect(
      quoted(bridge({ bridge: 1, type: "progress", at: 2, of: 1 })),
    ).toContain(malformed);
    const unknown =
      'study.answer was called for "nope", which is not a question in manifest.json';
    expect(guide).toContain(unknown);
    expect(
      quoted(
        bridge({
          bridge: 1,
          type: "answer",
          q: "nope",
          choice: 0,
          correct: true,
          firstTry: true,
        }),
      ),
    ).toContain(unknown);
  });

  it("quotes the outside-URL message", () => {
    const outside = '"https://cdn.example.com/a.js" is an outside URL';
    expect(guide).toContain(outside);
    expect(
      quoted(
        scanHtml(
          '<script src="https://cdn.example.com/a.js"></script>',
          "index.html",
        ),
      ),
    ).toContain(outside);
    const another = "points at another file";
    expect(guide).toContain(another);
    expect(quoted(scanHtml('<img src="a.png">', "index.html"))).toContain(
      another,
    );
  });
});

describe("the README", () => {
  const readme = readFileSync(resolve(docs, "../README.md"), "utf8");

  it("lists the three commands and the guide", () => {
    expect(readme).toContain("npm run check-item <folder>");
    expect(readme).toContain("npm run new-item -- --kind");
    expect(readme).toContain("npm run build-item <source.ts>");
    expect(readme).toContain("docs/content-format.md");
    expect(readme).toContain("docs/kits.md");
  });
});

describe("the links in the guide", () => {
  it("point at files that exist", () => {
    const links = [...guide.matchAll(/\]\(([^)#]+\.md)(?:#[^)]*)?\)/g)].map(
      (m) => m[1] ?? "",
    );
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(existsSync(resolve(docs, link))).toBe(true);
    }
  });
});

describe("the guide for narrated decks and listens states what the code does", () => {
  const scripts = (
    JSON.parse(readFileSync(resolve(docs, "../package.json"), "utf8")) as {
      scripts: Record<string, string>;
    }
  ).scripts;
  const section = (() => {
    const start = guide.indexOf("\n## Narrated decks and listens\n");
    const end = guide.indexOf("\n## Worked examples\n");
    if (start === -1 || end === -1) throw new Error("no narrated section");
    return guide.slice(start, end);
  })();

  it("names the command, its root script and the samples, which exist", () => {
    expect(section).toContain("npm run build-item content/src/<id>.ts");
    expect(scripts["build-item"]).toContain("cli/build-item.ts");
    for (const sample of ["observer-deck.ts", "observer-listen.ts"]) {
      expect(section).toContain(`packages/kits/src/samples/${sample}`);
      expect(
        existsSync(resolve(docs, "../packages/kits/src/samples", sample)),
      ).toBe(true);
    }
  });

  it("names the three variables of the site, as the code reads them", () => {
    for (const name of ENV_NAMES) expect(section).toContain(`\`${name}\``);
  });

  it("states the flags and the exit codes", () => {
    expect(section).toContain("`--silent --out <folder>`");
    expect(section).toContain("`-- --cache <folder>`");
    expect(section).toContain("The exit code is **0** when the item is built");
    expect(section).toContain("**1** for a source with problems");
    expect(section).toContain("**2** for a usage or environment error");
  });

  it("states the limits of the deck rules", () => {
    expect(section).toContain(`more than ${String(MAX_WORDS)} visible words`);
    expect(section).toContain(`over ${String(SPEECH_MAX_CHARS)} characters`);
    expect(section).toContain("fewer than 3 or more than 5 different options");
    expect(section).toContain(". , ; : ? ! ' ’ \" “ ” ( ) - – —");
  });

  it("states the bridge rules of a deck, where it opens, and its two layouts", () => {
    expect(section).toContain("`study.progress({ at, of })`");
    expect(section).toContain(
      "`study.answer({ q, choice, correct, firstTry })`",
    );
    expect(section).toContain("`firstTry` is true only for the first tap");
    expect(section).toContain("`study.done()` once");
    expect(section).toContain(
      "the deck posts nothing until the app's start (`study.onStart`)",
    );
    expect(section).toContain("(`#3` opens slide 3)");
    expect(section).toContain("A deck has two layouts");
    expect(section).toContain("600 px wide or less, portrait");
  });

  it("states the entry, the first chapter and the length of a listen", () => {
    expect(section).toContain(`\`${LISTEN_ENTRY}\``);
    expect(section).toContain("the first is at 0");
    expect(section).toContain(
      `more than ${String(LIMITS.minutesMax)} minutes is refused`,
    );
  });
});
