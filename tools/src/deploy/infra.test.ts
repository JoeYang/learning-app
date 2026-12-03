import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// These tests read the Terraform files as text. They are the guard on the rules that the
// account and the design set, so that an edit that breaks one fails here and not in AWS.

const root = fileURLToPath(new URL("../../../", import.meta.url));

function read(path: string): string {
  return readFileSync(`${root}${path}`, "utf8");
}

const files = readdirSync(`${root}infra`)
  .filter((name) => name.endsWith(".tf"))
  .sort();

/** Every Terraform file, as one text. */
function everything(): string {
  return files.map((name) => read(`infra/${name}`)).join("\n");
}

/**
 * The body of the first block whose opening line matches `header` (a regular
 * expression, matched from the start of a line). The braces are counted, so a nested
 * block or a `${...}` does not end it early.
 */
function block(source: string, header: RegExp): string {
  const found = new RegExp(`^${header.source}[^\\n]*\\{`, "m").exec(source);
  if (found === null) {
    throw new Error(`no block like ${String(header)}`);
  }
  let depth = 1;
  let at = found.index + found[0].length;
  const start = at;
  while (depth > 0 && at < source.length) {
    const char = source[at];
    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
    }
    at += 1;
  }
  if (depth !== 0) {
    throw new Error(`the block like ${String(header)} is not closed`);
  }
  return source.slice(start, at - 1);
}

/** The text after `name =` on its line, trimmed. */
function value(body: string, name: string): string {
  const found = new RegExp(`^\\s*${name}\\s*=\\s*(.+)$`, "m").exec(body);
  if (found?.[1] === undefined) {
    throw new Error(`no ${name} in the block`);
  }
  return found[1].trim();
}

describe("Terraform: the provider and the region", () => {
  const main = read("infra/main.tf");

  it("needs Terraform 1.9 or later and the AWS provider 6", () => {
    const settings = block(main, /terraform/);
    expect(settings).toMatch(/required_version\s*=\s*">= 1\.9"/);
    expect(settings).toMatch(/source\s*=\s*"hashicorp\/aws"/);
    expect(settings).toMatch(/version\s*=\s*"~> 6\.0"/);
  });

  it("puts everything in Sydney, and names no other region", () => {
    const provider = block(main, /provider "aws"/);
    expect(value(provider, "region")).toMatch(/^"ap-southeast-2"/);
    const regions = everything().match(
      /\b(?:us|eu|ap|sa|ca|me|af|il|mx)-[a-z]+-\d\b/g,
    );
    expect(new Set(regions)).toEqual(new Set(["ap-southeast-2"]));
  });

  it("tags everything with the project", () => {
    expect(block(main, /provider "aws"/)).toMatch(/default_tags/);
  });

  it("keeps the role path and the boundary of this account as defaults", () => {
    expect(value(block(main, /variable "role_path"/), "default")).toBe(
      '"/deploy/"',
    );
    expect(
      value(block(main, /variable "permissions_boundary"/), "default"),
    ).toBe('"DeployRoleBoundary"');
  });

  it("takes the Lambda zip and the public key from .deploy/ by default", () => {
    expect(value(block(main, /variable "lambda_zip"/), "default")).toBe(
      '"../.deploy/lambda.zip"',
    );
    expect(
      value(block(main, /variable "signing_public_key_file"/), "default"),
    ).toBe('"../.deploy/signing-public.pem"');
  });
});

describe("Terraform: the provider lockfile", () => {
  it("is there, and pins the AWS provider to a 6.x version", () => {
    const lock = read("infra/.terraform.lock.hcl");
    expect(lock).toMatch(/provider "registry\.terraform\.io\/hashicorp\/aws"/);
    expect(lock).toMatch(/version\s*=\s*"6\.\d+\.\d+"/);
  });
});

describe("Terraform: the private bucket and the table", () => {
  const storage = read("infra/storage.tf");

  it("blocks all public access to the bucket", () => {
    const body = block(
      storage,
      /resource "aws_s3_bucket_public_access_block" "files"/,
    );
    for (const name of [
      "block_public_acls",
      "block_public_policy",
      "ignore_public_acls",
      "restrict_public_buckets",
    ]) {
      expect(value(body, name)).toBe("true");
    }
  });

  it("names the bucket with the account id, so that the name is its own", () => {
    const body = block(storage, /resource "aws_s3_bucket" "files"/);
    expect(value(body, "bucket")).toContain(
      "${data.aws_caller_identity.me.account_id}",
    );
  });

  it("keeps the gate's tries under pk and sk, on demand, with TTL on expires", () => {
    const table = block(storage, /resource "aws_dynamodb_table" "events"/);
    expect(value(table, "hash_key")).toBe('"pk"');
    expect(value(table, "range_key")).toBe('"sk"');
    expect(value(table, "billing_mode")).toBe('"PAY_PER_REQUEST"');
    const ttl = block(table, /\s*ttl/);
    expect(value(ttl, "attribute_name")).toMatch(/^"expires"/);
    expect(value(ttl, "enabled")).toBe("true");
    expect(value(block(table, /\s*point_in_time_recovery/), "enabled")).toBe(
      "true",
    );
    // Both keys are strings, as packages/api writes them.
    expect(table.match(/type\s*=\s*"S"/g)).toHaveLength(2);
  });
});
