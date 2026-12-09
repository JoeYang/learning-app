import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Manifest, Topic } from "@joes-learning-app/schema";
import type { Paths } from "../types";

/** A repo on disk for the tests: a root with a `content/` folder, and the paths that point into it. */
export interface TestRepo {
  readonly root: string;
  readonly paths: Paths;
  /** Writes `content/<id>/manifest.json`, and the files named, and answers the folder. */
  addItem(
    manifest: Manifest,
    files?: Readonly<Record<string, string>>,
  ): Promise<string>;
  /**
   * Writes `content/topics/<name>.json`: the topic as JSON with two-space indents, or the text
   * given. `name` is the topic's id by default. Answers the file.
   */
  addTopic(topic: Topic | string, name?: string): Promise<string>;
  remove(): Promise<void>;
}

export async function makeRepo(): Promise<TestRepo> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "study-repo-")));
  const paths: Paths = {
    repoRoot: root,
    resultsFile: join(root, "results", "events.jsonl"),
    contentDir: join(root, "content"),
    sessionFile: join(root, "session.json"),
  };
  await mkdir(paths.contentDir, { recursive: true });
  return {
    root,
    paths,
    async addItem(manifest, files = {}) {
      const folder = join(paths.contentDir, manifest.id);
      await mkdir(folder, { recursive: true });
      await writeFile(
        join(folder, "manifest.json"),
        JSON.stringify(manifest, null, 2),
      );
      for (const [name, text] of Object.entries(files)) {
        await writeFile(join(folder, name), text);
      }
      return folder;
    },
    async addTopic(topic, name) {
      const folder = join(paths.contentDir, "topics");
      await mkdir(folder, { recursive: true });
      const file = join(
        folder,
        `${name ?? (typeof topic === "string" ? "topic" : topic.id)}.json`,
      );
      await writeFile(
        file,
        typeof topic === "string" ? topic : JSON.stringify(topic, null, 2),
      );
      return file;
    },
    async remove() {
      await rm(root, { recursive: true, force: true });
    },
  };
}
