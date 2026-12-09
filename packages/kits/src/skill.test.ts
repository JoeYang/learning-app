import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { ITEM_MAX_BYTES, MANIFEST_MAX_BYTES } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { SCREEN_MINUTES } from "./check/screen-limit";

const root = resolve(import.meta.dirname, "../../..");
const file = resolve(root, ".claude/skills/make-study-item/SKILL.md");
const source = readFileSync(file, "utf8");

/** The frontmatter as `key: value` lines, and the body after it. */
function parse(text: string): { fields: Map<string, string>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (match?.[1] === undefined || match[2] === undefined) {
    throw new Error("the skill has no frontmatter");
  }
  const fields = new Map<string, string>();
  for (const line of match[1].split("\n")) {
    const at = line.indexOf(": ");
    if (at === -1) throw new Error(`not a key: value line: ${line}`);
    fields.set(line.slice(0, at), line.slice(at + 2).trim());
  }
  return { fields, body: match[2] };
}

const { fields, body } = parse(source);

describe("the make-study-item skill: how Claude Code loads it", () => {
  it("is a SKILL.md in a folder of its own name, under .claude/skills", () => {
    expect(basename(file)).toBe("SKILL.md");
    expect(basename(dirname(file))).toBe("make-study-item");
    expect(basename(dirname(dirname(file)))).toBe("skills");
  });

  it("has a name that matches its folder", () => {
    expect(fields.get("name")).toBe(basename(dirname(file)));
  });

  it("has only the fields name and description", () => {
    expect([...fields.keys()].sort()).toEqual(["description", "name"]);
  });

  it("has a description of at most 1024 characters", () => {
    const description = fields.get("description") ?? "";
    expect(description.length).toBeGreaterThan(40);
    expect(description.length).toBeLessThanOrEqual(1024);
  });

  it("has a description that says when to use it", () => {
    const description = fields.get("description") ?? "";
    expect(description).toMatch(/^Use when /);
    expect(description).toContain("content/");
    for (const kind of ["deck", "quiz", "listen", "html"]) {
      expect(description).toContain(kind);
    }
  });
});

describe("the make-study-item skill: what it tells the session", () => {
  it("names the guide, the template command and the check command", () => {
    expect(body).toContain("docs/content-format.md");
    expect(body).toContain("npm run new-item -- --kind");
    expect(body).toContain("npm run check-item content/");
  });

  it("tells the session to read the guide first", () => {
    expect(body.indexOf("docs/content-format.md")).toBeLessThan(
      body.indexOf("npm run new-item"),
    );
  });

  it("tells the session to run the check until it passes, and to show the output", () => {
    expect(body).toContain("until it passes");
    expect(body).toMatch(/show (?:its|the) output/i);
    expect(body).toMatch(/exits? 0/);
  });

  it("keeps the bridge script, the one-file rule, the key and the why", () => {
    expect(body).toContain("bridge script");
    expect(body).toContain("one-file rule");
    expect(body).toContain("`answer`");
    expect(body).toContain("`why`");
  });

  it("states the click rule's two selectors", () => {
    expect(body).toContain("`[data-study-choice]`");
    expect(body).toContain("`[data-study-next]`");
  });

  it("states the size limits that the code has", () => {
    expect(body).toContain(`${String(ITEM_MAX_BYTES / (1024 * 1024))} MiB`);
    expect(body).toContain(`${String(MANIFEST_MAX_BYTES / 1024)} KiB`);
  });

  it("states the time limit of each screen, from the code", () => {
    expect(body).toContain("topic");
    for (const [screen, minutes] of Object.entries(SCREEN_MINUTES)) {
      expect(body).toContain(`\`${screen}\` topic`);
      expect(body).toContain(`${String(minutes)} minutes`);
    }
  });

  it("tells the session how to put an item in a topic, and how to check a topic", () => {
    expect(body).toContain("content/topics/<topic>.json");
    expect(body).toContain("--topic <topic>");
    expect(body).toContain("last phase");
    expect(body).toContain("npm run check-topic content/topics/<topic>.json");
  });

  it("tells the session not to change the checker to make an item pass", () => {
    expect(body).toMatch(/do not change the checker/i);
  });

  it("tells the session to build a narrated deck or a listen from a sample with build-item", () => {
    expect(body).toContain("npm run build-item content/src/<id>.ts");
    expect(body).toContain("packages/kits/src/samples/observer-deck.ts");
    expect(body).toContain("observer-listen.ts");
    expect(body).toContain("--silent --out <folder>");
    expect(body).toMatch(/must exit 0/);
    expect(fields.get("description")).toContain("npm run build-item");
  });

  it("names the three variables that the speech needs", () => {
    for (const name of [
      "STUDY_SITE_URL",
      "STUDY_PASSCODE",
      "STUDY_OWNER_TOKEN",
    ]) {
      expect(body).toContain(`\`${name}\``);
    }
  });
});

describe("the make-study-item skill: what it points at exists", () => {
  const scripts = (
    JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    }
  ).scripts;

  it("points at a guide that exists", () => {
    expect(existsSync(resolve(root, "docs/content-format.md"))).toBe(true);
  });

  it("points at the four root scripts, and they exist", () => {
    expect(scripts["new-item"]).toContain("new-item.ts");
    expect(scripts["check-item"]).toContain("check-item.ts");
    expect(scripts["check-topic"]).toContain("check-topic.ts");
    expect(scripts["build-item"]).toContain("build-item.ts");
    for (const name of [
      "new-item",
      "check-item",
      "check-topic",
      "build-item",
    ]) {
      const target = /(\S+\.ts)/.exec(scripts[name] ?? "")?.[1];
      expect(target).toBeDefined();
      expect(existsSync(resolve(root, target ?? "missing"))).toBe(true);
    }
  });

  it("points at the samples, and they exist", () => {
    for (const sample of ["observer-deck.ts", "observer-listen.ts"]) {
      expect(
        existsSync(resolve(root, "packages/kits/src/samples", sample)),
      ).toBe(true);
    }
  });

  it("is listed in the README's docs, or the guide, so that a person can find it", () => {
    const guide = readFileSync(resolve(root, "docs/content-format.md"), "utf8");
    expect(guide + readFileSync(resolve(root, "README.md"), "utf8")).toContain(
      "make-study-item",
    );
  });
});
