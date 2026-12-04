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
 * The body of every block whose opening line matches `header` (a regular expression,
 * matched from the start of a line), in order. The braces are counted, so a nested
 * block or a `${...}` does not end one early.
 */
function blocks(source: string, header: RegExp): string[] {
  const opening = new RegExp(`^${header.source}[^\\n]*\\{`, "gm");
  const bodies: string[] = [];
  for (const found of source.matchAll(opening)) {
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
    bodies.push(source.slice(start, at - 1));
  }
  return bodies;
}

/** The body of the first block that matches, or an error. */
function block(source: string, header: RegExp): string {
  const [first] = blocks(source, header);
  if (first === undefined) {
    throw new Error(`no block like ${String(header)}`);
  }
  return first;
}

/** A line without its `# comment`: a `#` inside quotes is not one. */
function withoutComment(line: string): string {
  let quoted = false;
  for (let at = 0; at < line.length; at += 1) {
    if (line[at] === '"') {
      quoted = !quoted;
    } else if (line[at] === "#" && !quoted) {
      return line.slice(0, at);
    }
  }
  return line;
}

/** The text after `name =` on its line, without a comment, trimmed. */
function value(body: string, name: string): string {
  const found = new RegExp(`^\\s*${name}\\s*=\\s*(.+)$`, "m").exec(body);
  if (found?.[1] === undefined) {
    throw new Error(`no ${name} in the block`);
  }
  return withoutComment(found[1]).trim();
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

/** Every action the role's policy allows, in the order written. */
function allowedActions(api: string): string[] {
  const policy = block(api, /resource "aws_iam_role_policy" "api"/);
  const lists = [...policy.matchAll(/Action\s*=\s*(\[[^\]]*\]|"[^"]*")/g)];
  return lists.flatMap((found) =>
    [...(found[1] ?? "").matchAll(/"([^"]+)"/g)].map((one) => one[1] ?? ""),
  );
}

describe("Terraform: the API role and the Lambda", () => {
  const api = read("infra/api.tf");

  it("puts the role under the account's path with its boundary", () => {
    const role = block(api, /resource "aws_iam_role" "api"/);
    expect(value(role, "path")).toContain("var.role_path");
    expect(role).toMatch(
      /permissions_boundary\s*=[\s\S]*?policy\/\$\{var\.permissions_boundary\}/,
    );
    // Either may be emptied for another account, and then it is not set.
    expect(role).toMatch(/var\.role_path == ""/);
    expect(role).toMatch(/var\.permissions_boundary == ""/);
  });

  it("lets only the Lambda service take the role", () => {
    const role = block(api, /resource "aws_iam_role" "api"/);
    expect(role).toContain('Service = "lambda.amazonaws.com"');
  });

  it("allows nothing but what the gate needs", () => {
    expect(allowedActions(api).sort()).toEqual(
      [
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:Query",
        "dynamodb:UpdateItem",
        "kms:Decrypt",
        "logs:CreateLogStream",
        "logs:PutLogEvents",
        "polly:SynthesizeSpeech",
        "s3:GetObject",
        "s3:PutObject",
        "ssm:GetParameters",
      ].sort(),
    );
    expect(api).not.toMatch(/Action\s*=\s*"\*"/);
    expect(api).not.toMatch(/"[a-z0-9]+:\*"/);
  });

  it("may write and read objects under items/ only: s3:PutObject and s3:GetObject are its only S3 rights", () => {
    const s3 = allowedActions(api).filter((action) => action.startsWith("s3:"));
    expect(s3.sort()).toEqual(["s3:GetObject", "s3:PutObject"]);
    const policy = block(api, /resource "aws_iam_role_policy" "api"/);
    const statement =
      policy
        .split(/(?=Effect\s*=)/)
        .find((part) => part.includes("s3:PutObject")) ?? "";
    // The two rights are one statement, on the objects of items/ and on nothing else.
    expect(statement).toContain("s3:GetObject");
    expect(value(statement, "Resource")).toBe(
      '"${aws_s3_bucket.files.arn}/items/*"',
    );
    // It is never given the bucket itself, nor a wildcard over the bucket: that would
    // also give it ListBucket or the other objects.
    expect(policy.match(/aws_s3_bucket\.files\.arn/g)).toHaveLength(1);
    expect(policy).not.toMatch(/s3:(List|Delete|\*)/);
  });

  it("may ask Polly to speak, and may do nothing else with Polly", () => {
    const polly = allowedActions(api).filter((action) =>
      action.startsWith("polly:"),
    );
    expect(polly).toEqual(["polly:SynthesizeSpeech"]);
    const policy = block(api, /resource "aws_iam_role_policy" "api"/);
    const statement =
      policy
        .split(/(?=Effect\s*=)/)
        .find((part) => part.includes("polly:SynthesizeSpeech")) ?? "";
    // Speech names no resource of its own, so the right is on "*"; it is the one right.
    expect(value(statement, "Resource")).toBe('"*"');
    expect(statement).not.toMatch(/s3:|dynamodb:|ssm:|kms:|logs:/);
  });

  it("reads only the site's own parameters, and decrypts only through Parameter Store", () => {
    const policy = block(api, /resource "aws_iam_role_policy" "api"/);
    expect(policy).toContain("parameter${local.parameter_prefix}/*");
    expect(policy).toMatch(
      /"kms:ViaService"\s*=\s*"ssm\.\$\{data\.aws_region\.here\.region\}\.amazonaws\.com"/,
    );
  });

  it("reaches only its own table and its own log group", () => {
    const policy = block(api, /resource "aws_iam_role_policy" "api"/);
    expect(policy).toMatch(/Resource\s*=\s*aws_dynamodb_table\.events\.arn/);
    expect(policy).toContain("${aws_cloudwatch_log_group.api.arn}:*");
  });

  it("runs on the Node runtime that .nvmrc names", () => {
    const major = /^v?(\d+)/.exec(read(".nvmrc").trim())?.[1];
    expect(major).toBeDefined();
    const lambda = block(api, /resource "aws_lambda_function" "api"/);
    expect(value(lambda, "runtime")).toBe(`"nodejs${major ?? ""}.x"`);
  });

  it("names the handler that packages/api exports", () => {
    const lambda = block(api, /resource "aws_lambda_function" "api"/);
    expect(value(lambda, "handler")).toBe('"lambda.handler"');
    // lambda.handler is the export `handler` of the file lambda.*
    expect(read("packages/api/src/lambda.ts")).toMatch(
      /^export const handler\b/m,
    );
  });

  it("gives the Lambda the three variables that packages/api reads", () => {
    const source = read("packages/api/src/lambda.ts");
    const lambda = block(api, /resource "aws_lambda_function" "api"/);
    const variables = block(lambda, /\s*environment/);
    expect(variables).toMatch(/TABLE\s*=\s*aws_dynamodb_table\.events\.name/);
    expect(variables).toMatch(/BUCKET\s*=\s*aws_s3_bucket\.files\.bucket/);
    expect(variables).toMatch(/PARAMETER_PREFIX\s*=\s*local\.parameter_prefix/);
    expect(source).toContain("env.TABLE");
    expect(source).toContain("env.BUCKET");
    expect(source).toContain("env.PARAMETER_PREFIX");
  });

  it("waits long enough for a speech call at its limit, and not longer than CloudFront waits", () => {
    const lambda = block(api, /resource "aws_lambda_function" "api"/);
    const seconds = Number(value(lambda, "timeout"));
    const limit = /SPEECH_TIMEOUT_MS\s*=\s*([\d_]+)/.exec(
      read("packages/api/src/owner/polly.ts"),
    )?.[1];
    expect(limit).toBeDefined();
    const speech = Number((limit ?? "").replaceAll("_", "")) / 1000;
    // Room for what comes before and after the call; the call is stopped by its own limit.
    expect(seconds).toBeGreaterThanOrEqual(speech + 3);
    // CloudFront waits 30 seconds for an origin by default: the Lambda answers first.
    expect(seconds).toBeLessThan(30);
  });

  it("opens the function's address only to requests CloudFront has signed", () => {
    const url = block(api, /resource "aws_lambda_function_url" "api"/);
    expect(value(url, "authorization_type")).toBe('"AWS_IAM"');
  });

  it("keeps its logs for 30 days", () => {
    const logs = block(api, /resource "aws_cloudwatch_log_group" "api"/);
    expect(value(logs, "retention_in_days")).toBe("30");
  });
});

/** The distribution's behaviours: the default one first, then the ordered ones. */
function behaviours(edge: string): { path: string; body: string }[] {
  const site = block(edge, /resource "aws_cloudfront_distribution" "site"/);
  return [
    ...blocks(site, /\s*default_cache_behavior/).map((body) => ({
      path: "default",
      body,
    })),
    ...blocks(site, /\s*ordered_cache_behavior/).map((body) => ({
      path: JSON.parse(value(body, "path_pattern")) as string,
      body,
    })),
  ];
}

function behaviourFor(edge: string, path: string): string {
  const found = behaviours(edge).find((one) => one.path === path);
  if (found === undefined) {
    throw new Error(`no behaviour for ${path}`);
  }
  return found.body;
}

describe("Terraform: the headers", () => {
  const edge = read("infra/edge.tf");
  const policy = (name: string) =>
    block(
      edge,
      new RegExp(`resource "aws_cloudfront_response_headers_policy" "${name}"`),
    );

  it("lets the app frame its own pages, and DENY is nowhere", () => {
    for (const name of ["site", "items"]) {
      const frame = block(policy(name), /\s*frame_options/);
      expect(value(frame, "frame_option")).toBe('"SAMEORIGIN"');
      expect(value(frame, "override")).toBe("true");
    }
    expect(everything()).not.toContain("DENY");
  });

  it.each(["site", "items"])(
    "the %s policy has the other safe headers",
    (name) => {
      const body = policy(name);
      expect(value(block(body, /\s*content_type_options/), "override")).toBe(
        "true",
      );
      expect(value(block(body, /\s*referrer_policy/), "referrer_policy")).toBe(
        '"no-referrer"',
      );
      expect(
        value(
          block(body, /\s*strict_transport_security/),
          "access_control_max_age_sec",
        ),
      ).toBe("31536000");
      expect(body).toMatch(/header\s*=\s*"X-Robots-Tag"/);
      expect(body).toMatch(/value\s*=\s*"noindex, nofollow"/);
    },
  );

  it("serves the items with a sandbox that still runs their scripts, and no page without it", () => {
    const csp = block(policy("items"), /\s*content_security_policy/);
    expect(value(csp, "content_security_policy")).toBe(
      '"sandbox allow-scripts"',
    );
    expect(value(csp, "override")).toBe("true");
    expect(policy("site")).not.toContain("content_security_policy");
  });

  it("uses the items policy for /items/* and the site policy for the rest", () => {
    for (const { path, body } of behaviours(edge)) {
      const wanted = path === "/items/*" ? "items" : "site";
      expect(value(body, "response_headers_policy_id")).toBe(
        `aws_cloudfront_response_headers_policy.${wanted}.id`,
      );
    }
  });
});

describe("Terraform: who gets in", () => {
  const edge = read("infra/edge.tf");

  it("has a behaviour for every address that this design names", () => {
    expect(behaviours(edge).map((one) => one.path)).toEqual([
      "default",
      "/login.html",
      "/api/login",
      "/api/*",
      "/items/*",
    ]);
  });

  it("opens only /login.html and /api/login: every other behaviour needs the cookies", () => {
    const open = behaviours(edge)
      .filter((one) => !one.body.includes("trusted_key_groups"))
      .map((one) => one.path);
    expect(open).toEqual(["/login.html", "/api/login"]);
    for (const { body } of behaviours(edge)) {
      if (body.includes("trusted_key_groups")) {
        expect(value(body, "trusted_key_groups")).toBe(
          "[aws_cloudfront_key_group.signing.id]",
        );
      }
    }
  });

  it("serves the files from the private bucket, to GET and HEAD only", () => {
    for (const path of ["default", "/login.html", "/items/*"]) {
      const body = behaviourFor(edge, path);
      expect(value(body, "target_origin_id")).toBe('"files"');
      expect(value(body, "allowed_methods")).toBe('["GET", "HEAD"]');
    }
  });

  it("sends the API calls to the Lambda, never cached, with every header but Host", () => {
    for (const path of ["/api/login", "/api/*"]) {
      const body = behaviourFor(edge, path);
      expect(value(body, "target_origin_id")).toBe('"api"');
      expect(value(body, "cache_policy_id")).toBe("local.cache_nothing");
      expect(value(body, "origin_request_policy_id")).toBe(
        "local.pass_all_but_host",
      );
      expect(value(body, "viewer_protocol_policy")).toBe('"https-only"');
      expect(value(body, "allowed_methods")).toBe("local.every_method");
    }
  });

  it("shows /login.html in place of a refusal, and does not keep it", () => {
    const answer = block(edge, /\s*custom_error_response/);
    expect(value(answer, "error_code")).toBe("403");
    expect(value(answer, "response_page_path")).toBe('"/login.html"');
    expect(value(answer, "error_caching_min_ttl")).toBe("0");
    // Only 403 is turned into the login page: a missing file stays a 404.
    expect(edge.match(/custom_error_response\s*\{/g)).toHaveLength(1);
  });

  it("makes the cookies' key group from the public key, with the new key in place first", () => {
    const key = block(edge, /resource "aws_cloudfront_public_key" "signing"/);
    expect(value(key, "encoded_key")).toBe("file(var.signing_public_key_file)");
    expect(key).toMatch(/create_before_destroy\s*=\s*true/);
    const group = block(edge, /resource "aws_cloudfront_key_group" "signing"/);
    expect(value(group, "items")).toBe(
      "[aws_cloudfront_public_key.signing.id]",
    );
  });

  it("signs its calls to the bucket and to the Lambda", () => {
    for (const [name, kind] of [
      ["files", "s3"],
      ["api", "lambda"],
    ] as const) {
      const body = block(
        edge,
        new RegExp(`resource "aws_cloudfront_origin_access_control" "${name}"`),
      );
      expect(value(body, "origin_access_control_origin_type")).toBe(
        `"${kind}"`,
      );
      expect(value(body, "signing_behavior")).toBe('"always"');
      expect(value(body, "signing_protocol")).toBe('"sigv4"');
    }
  });

  it("uses CloudFront's own certificate and no other site's names", () => {
    const site = block(edge, /resource "aws_cloudfront_distribution" "site"/);
    expect(site).toMatch(/cloudfront_default_certificate\s*=\s*true/);
    expect(site).not.toContain("aliases");
  });
});

describe("Terraform: what may reach the bucket and the Lambda", () => {
  const edge = read("infra/edge.tf");
  const distribution = "aws_cloudfront_distribution.site.arn";

  it("lets only this distribution read or list the bucket", () => {
    const policy = block(edge, /resource "aws_s3_bucket_policy" "files"/);
    expect(policy).toContain(
      'Principal = { Service = "cloudfront.amazonaws.com" }',
    );
    expect(policy).toMatch(/Action\s*=\s*\["s3:GetObject", "s3:ListBucket"\]/);
    expect(policy).toContain(
      `Condition = { StringEquals = { "AWS:SourceArn" = ${distribution} } }`,
    );
    expect(policy.match(/Statement\s*=\s*\[\{/g)).toHaveLength(1);
  });

  it("lets only this distribution call the function's address and the function", () => {
    const wanted = [
      ["edge_url", "lambda:InvokeFunctionUrl", "AWS_IAM"],
      ["edge_invoke", "lambda:InvokeFunction", undefined],
    ] as const;
    for (const [name, action, auth] of wanted) {
      const body = block(
        edge,
        new RegExp(`resource "aws_lambda_permission" "${name}"`),
      );
      expect(value(body, "action")).toBe(`"${action}"`);
      expect(value(body, "principal")).toBe('"cloudfront.amazonaws.com"');
      expect(value(body, "source_arn")).toBe(distribution);
      if (auth !== undefined) {
        expect(value(body, "function_url_auth_type")).toBe(`"${auth}"`);
      }
    }
  });
});

describe("Terraform: the outputs and the site parameter", () => {
  const outputs = read("infra/outputs.tf");

  it("shows the four values that the deploy command reads", () => {
    for (const name of ["domain", "distribution_id", "bucket", "table"]) {
      expect(outputs).toMatch(new RegExp(`output "${name}"`));
    }
  });

  it("writes the one parameter that is not a secret, in the form packages/api reads", () => {
    const site = block(outputs, /resource "aws_ssm_parameter" "site"/);
    expect(value(site, "name")).toBe('"${local.parameter_prefix}/site"');
    expect(value(site, "type")).toBe('"String"');
    expect(site).toMatch(
      /domain\s*=\s*aws_cloudfront_distribution\.site\.domain_name/,
    );
    expect(site).toMatch(
      /keyPairId\s*=\s*aws_cloudfront_public_key\.signing\.id/,
    );
    // packages/api must read the same name and the same two fields.
    const reader = read("packages/api/src/settings.ts");
    expect(reader).toContain("/site`");
    expect(reader).toContain("keyPairId");
  });

  it("holds no secret: the key and the passcode's hash are never made by Terraform", () => {
    const parameters = everything().match(
      /resource "aws_ssm_parameter" "[^"]+"/g,
    );
    expect(parameters).toEqual(['resource "aws_ssm_parameter" "site"']);
    expect(everything()).not.toContain("SecureString");
    expect(everything()).not.toMatch(/passcode-hash|signing-key/);
  });
});
