import { readFileSync, statSync } from "node:fs";
import * as fsp from "node:fs/promises";
import type { Files } from "../deploy/secrets";
import { fakeRunner, type Answer, type Call, type fakeReport } from "./fakes";

/** What each `aws ssm put-parameter` was given, read from its file at the moment of the call. */
export interface Put {
  readonly name: string;
  readonly type: string;
  readonly overwrite: boolean;
  readonly value: string;
  readonly mode: number;
  readonly path: string;
}

/** A fake aws that reads the file named by `--value file://...` while the call is on. */
export function awsThatStores(
  answer: (put: Put, number: number) => Answer = () => undefined,
) {
  const puts: Put[] = [];
  const fake = fakeRunner((call) => {
    if (call.args[1] !== "put-parameter") {
      return "";
    }
    const at = (flag: string) => call.args[call.args.indexOf(flag) + 1] ?? "";
    const target = at("--value");
    const isFile = target.startsWith("file://");
    const path = target.replace(/^file:\/\//, "");
    const put: Put = {
      name: at("--name"),
      type: at("--type"),
      overwrite: call.args.includes("--overwrite"),
      value: isFile ? readFileSync(path, "utf8") : target,
      mode: isFile ? statSync(path).mode & 0o777 : 0,
      path,
    };
    puts.push(put);
    return answer(put, puts.length);
  });
  return { ...fake, puts };
}

/** Everything the code showed or ran, as lines: none may hold a secret. */
export function everythingShown(
  calls: Call[],
  report: ReturnType<typeof fakeReport>,
): string {
  return [
    ...calls.map((call) => call.line),
    ...report.said,
    ...report.noted,
  ].join("\n");
}

/** Files whose writing leaves half a file and fails, as a full disk does. */
export const failingWrite: Files = {
  mkdir: fsp.mkdir,
  readFile: fsp.readFile,
  rename: fsp.rename,
  rm: fsp.rm,
  stat: fsp.stat,
  writeFile: (async (path: string) => {
    await fsp.writeFile(path, "half");
    throw new Error("ENOSPC: no space left on device");
  }) as Files["writeFile"],
};
