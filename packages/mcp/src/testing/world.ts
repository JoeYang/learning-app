import type { CheckResult } from "@joes-learning-app/kits";
import { afterEach, beforeEach } from "vitest";
import type { PublishDeps } from "../publish";
import { FakeApi, type FakeApiOptions } from "./fake-api";
import { makeRepo, type TestRepo } from "./folders";
import { clientFor } from "./harness";

/** A check that passes, for a test that is not about the check. */
export const passingCheck = (): Promise<CheckResult> =>
  Promise.resolve({ ok: true, problems: [] });

/** What a test of the tools works with: the fake site, a repo on disk, and the deps of a publish. */
export interface World {
  readonly fake: FakeApi;
  readonly repo: TestRepo;
  /** The deps of `publishItem`, for this fake and this repo, with a check that passes. */
  deps(overrides?: Partial<PublishDeps>): PublishDeps;
}

/**
 * Starts a fake site (with its upload form) and a repo before each test of the file that calls
 * it, and removes them after. Call it once, at the top of the file.
 */
export function useWorld(options: FakeApiOptions = {}): World {
  let fake: FakeApi | undefined;
  let repo: TestRepo | undefined;
  beforeEach(async () => {
    fake = await FakeApi.start({ uploads: true, ...options });
    repo = await makeRepo();
  });
  afterEach(async () => {
    await fake?.close();
    await repo?.remove();
  });
  const need = <T>(value: T | undefined): T => {
    if (value === undefined) {
      throw new Error("useWorld: used outside a test");
    }
    return value;
  };
  return {
    get fake() {
      return need(fake);
    },
    get repo() {
      return need(repo);
    },
    deps(overrides = {}) {
      return {
        client: clientFor(need(fake)),
        paths: need(repo).paths,
        checkItem: passingCheck,
        ...overrides,
      };
    },
  };
}
