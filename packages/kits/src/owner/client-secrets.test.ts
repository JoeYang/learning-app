import { beforeEach, describe, expect, it } from "vitest";
import { FakeSite, type Reply } from "../testing/fake-site";
import { failure, makeClient } from "../testing/owner";
import type { OwnerClientOptions } from "./client";
import { fromEnv } from "./env";

let site: FakeSite;
let slept: number[];

beforeEach(() => {
  site = new FakeSite();
  slept = [];
});

const make = (over: Partial<OwnerClientOptions> = {}) =>
  makeClient(site, slept, over);

describe("no secret is in any message", () => {
  const PASSCODE = "pass-SECRET-123456";
  const TOKEN = "token-SECRET-654321";
  const COOKIE = "cookie-SECRET-777777";
  const SECRETS = [PASSCODE, TOKEN, COOKIE];
  const login: Reply = {
    json: { ok: true },
    cookies: [`CloudFront-Policy=${COOKIE}; Path=/`],
  };
  const echo = `bad request: ${PASSCODE} ${TOKEN} ${COOKIE}`;

  const scenarios: [string, Reply[]][] = [
    [
      "a 400 that repeats everything",
      [login, { status: 400, json: { error: echo } }],
    ],
    [
      "a 401 that repeats everything",
      [login, { status: 401, json: { error: echo } }],
    ],
    ["a 404", [login, { status: 404, json: { error: echo } }]],
    ["a 429", [login, { status: 429, json: { error: echo } }]],
    [
      "a 503 three times",
      [
        login,
        ...Array.from({ length: 3 }, () => ({
          status: 503,
          json: { error: echo },
        })),
      ],
    ],
    ["a web page", [login, { text: `<html>${echo}</html>` }]],
    [
      "a fault that repeats everything",
      [
        login,
        ...Array.from({ length: 3 }, () => ({ fault: new TypeError(echo) })),
      ],
    ],
    ["a login that is refused", [{ status: 401, json: { error: echo } }]],
    ["a login that is locked", [{ status: 429, json: { error: echo } }]],
    ["a login page", [{ text: echo }]],
    [
      "an answer that is not the route's",
      [login, { json: { error: echo, audio: echo } }],
    ],
    [
      "audio that is not sound",
      [
        login,
        {
          json: { format: "mp3", audio: Buffer.from(echo).toString("base64") },
        },
      ],
    ],
  ];

  it.each(scenarios)("%s", async (_name, replies) => {
    site.passcode = PASSCODE;
    site.token = TOKEN;
    site.queue(...replies);
    const error = await failure(
      make({ passcode: PASSCODE, token: TOKEN }).speech("Hello."),
    );
    const seen = [
      error.message,
      error.name,
      error.kind,
      String(error),
      error.stack ?? "",
      JSON.stringify(error, Object.getOwnPropertyNames(error)),
    ].join("\n");
    for (const secret of SECRETS) expect(seen).not.toContain(secret);
  });

  it("does not leave a secret in a missing-variable message", () => {
    for (const secret of SECRETS) {
      try {
        fromEnv({ STUDY_PASSCODE: PASSCODE, STUDY_OWNER_TOKEN: TOKEN });
      } catch (error) {
        expect((error as Error).message).not.toContain(secret);
      }
    }
  });
});
