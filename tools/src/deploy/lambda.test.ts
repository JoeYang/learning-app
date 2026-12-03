import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { unzipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeReport } from "../testing/fakes";
import { DeployError } from "./run";
import { packageLambda } from "./lambda";

const root = fileURLToPath(new URL("../../../", import.meta.url));

let work: string;

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "lambda-test-"));
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The file the Lambda's handler names in infra/api.tf: "lambda.handler" is lambda.* . */
function handlerOfTerraform(): { file: string; exported: string } {
  const api = readFileSync(`${root}infra/api.tf`, "utf8");
  const found = /^\s*handler\s*=\s*"([^".]+)\.([^".]+)"/m.exec(api);
  if (found?.[1] === undefined || found[2] === undefined) {
    throw new Error("no handler in infra/api.tf");
  }
  return { file: found[1], exported: found[2] };
}

async function pack(
  out: string,
  extra: Partial<Parameters<typeof packageLambda>[0]> = {},
) {
  return packageLambda({ root, outDir: out, report: fakeReport(), ...extra });
}

describe("packageLambda: what is in the zip", () => {
  it("holds the one file that the handler in infra/api.tf names", async () => {
    const out = join(work, ".deploy");
    const made = await pack(out);
    expect(made.path).toBe(join(out, "lambda.zip"));
    const { file } = handlerOfTerraform();
    const entries = unzipSync(readFileSync(made.path));
    expect(Object.keys(entries)).toEqual([`${file}.mjs`]);
  });

  it("bundles a module that loads and exports the handler infra/api.tf names", async () => {
    const out = join(work, ".deploy");
    const made = await pack(out);
    const { file, exported } = handlerOfTerraform();
    const code = unzipSync(readFileSync(made.path))[`${file}.mjs`];
    expect(code).toBeDefined();
    const where = join(work, "unpacked");
    mkdirSync(where);
    writeFileSync(join(where, `${file}.mjs`), code ?? new Uint8Array());

    vi.stubEnv("TABLE", "");
    vi.stubEnv("PARAMETER_PREFIX", "");
    const loaded = (await import(
      /* @vite-ignore */ pathToFileURL(join(where, `${file}.mjs`)).href
    )) as Record<string, unknown>;
    expect(typeof loaded[exported]).toBe("function");

    // With no table named, the handler says the site is not ready, and reaches no AWS.
    const answer = await (
      loaded[exported] as (event: unknown) => Promise<{ statusCode: number }>
    )({});
    expect(answer.statusCode).toBe(503);
  });

  it("has the AWS SDK inside it, because the Node runtime does not carry it", async () => {
    const made = await pack(join(work, ".deploy"));
    const { file } = handlerOfTerraform();
    const code = Buffer.from(
      unzipSync(readFileSync(made.path))[`${file}.mjs`] ?? new Uint8Array(),
    ).toString("utf8");
    expect(code).not.toMatch(/from\s*["']@aws-sdk\//);
    expect(code).toContain("DynamoDBClient");
    expect(code).toContain("GetParametersCommand");
  });

  it("marks the file readable, as Lambda needs", async () => {
    const made = await pack(join(work, ".deploy"));
    const bytes = readFileSync(made.path);
    // The central directory entry: "made by" 3 (Unix) and a mode of 0100644 in the top 16 bits.
    const at = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    expect(at).toBeGreaterThan(0);
    expect(bytes.readUInt8(at + 5)).toBe(3);
    expect(bytes.readUInt32LE(at + 38) >>> 16).toBe(0o100644);
  });
});

describe("packageLambda: the same code gives the same bytes", () => {
  it("makes identical zips in two runs, in two folders", async () => {
    const first = await pack(join(work, "one"));
    const second = await pack(join(work, "two"));
    expect(sha256(readFileSync(first.path))).toBe(
      sha256(readFileSync(second.path)),
    );
    expect(first.sha256).toBe(second.sha256);
    expect(first.bytes).toBe(second.bytes);
  });

  it("makes the same zip whatever the time zone, with a fixed date", async () => {
    const before = process.env.TZ;
    try {
      const hashes = new Set<string>();
      for (const zone of ["UTC", "Pacific/Auckland", "America/New_York"]) {
        process.env.TZ = zone;
        const made = await pack(join(work, zone.replace("/", "-")));
        hashes.add(sha256(readFileSync(made.path)));
      }
      expect(hashes.size).toBe(1);
      const bytes = readFileSync(join(work, "UTC", "lambda.zip"));
      // The local header: time at 10, date at 12, as MS-DOS fields. 1 Jan 2020, 00:00.
      expect(bytes.readUInt16LE(10)).toBe(0);
      expect(bytes.readUInt16LE(12)).toBe(((2020 - 1980) << 9) | (1 << 5) | 1);
    } finally {
      if (before === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = before;
      }
    }
  });
});

describe("packageLambda: build for the right Node", () => {
  it("targets the Node major in .nvmrc, as one bundle for Node", async () => {
    const major = /^v?(\d+)/.exec(readFileSync(`${root}.nvmrc`, "utf8"))?.[1];
    const build = vi.fn().mockResolvedValue({
      outputFiles: [
        { contents: new TextEncoder().encode("export const handler = 1;") },
      ],
      errors: [],
      warnings: [],
    });
    await pack(join(work, ".deploy"), { build });
    expect(build).toHaveBeenCalledTimes(1);
    const options = build.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(options.target).toBe(`node${major ?? ""}`);
    expect(options.platform).toBe("node");
    expect(options.format).toBe("esm");
    expect(options.bundle).toBe(true);
    expect(options.write).toBe(false);
    expect(String(options.entryPoints)).toContain("packages/api/src/lambda.ts");
  });
});

describe("packageLambda: when it cannot", () => {
  function broken(): string {
    const entry = join(work, "broken.ts");
    writeFileSync(entry, "export const handler = (;\n");
    return entry;
  }

  it("stops with the step named, and keeps the old zip, when the build fails", async () => {
    const out = join(work, ".deploy");
    const good = await pack(out);
    const old = readFileSync(good.path);

    const failure = await pack(out, { entry: broken() }).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("package");
    expect((failure as DeployError).message).toContain(
      "the Lambda was not packaged",
    );
    expect(readFileSync(good.path).equals(old)).toBe(true);
    expect(readdirSync(out)).toEqual(["lambda.zip"]);
  });

  it("stops when the entry file is not there", async () => {
    await expect(
      pack(join(work, ".deploy"), { entry: join(work, "missing.ts") }),
    ).rejects.toThrow(/package: the Lambda was not packaged/);
    expect(readdirSync(work)).toEqual([]);
  });

  it("stops with the step named when the build itself throws", async () => {
    const build = vi
      .fn()
      .mockRejectedValue(new Error("the esbuild service stopped"));
    await expect(pack(join(work, ".deploy"), { build })).rejects.toThrow(
      /package: the Lambda was not packaged: the esbuild service stopped/,
    );
  });

  it("stops when the build answers with no file", async () => {
    const build = vi
      .fn()
      .mockResolvedValue({ outputFiles: [], errors: [], warnings: [] });
    await expect(pack(join(work, ".deploy"), { build })).rejects.toThrow(
      /made no file/,
    );
  });

  it("leaves no temporary file, and the old zip, when the zip cannot be put in place", async () => {
    const out = join(work, ".deploy");
    // A folder where the zip should go makes the final rename fail.
    mkdirSync(join(out, "lambda.zip"), { recursive: true });
    const failure = await pack(out).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeployError);
    expect((failure as DeployError).step).toBe("package");
    expect(readdirSync(out)).toEqual(["lambda.zip"]);
  });

  it("stops when the folder for the zip cannot be made", async () => {
    const blocker = join(work, "a-file");
    writeFileSync(blocker, "x");
    await expect(pack(join(blocker, "inside"))).rejects.toThrow(
      /package: the Lambda was not packaged/,
    );
  });
});
