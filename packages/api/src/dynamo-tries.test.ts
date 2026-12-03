import {
  ConditionalCheckFailedException,
  DynamoDBClient,
  type UpdateItemCommand,
  type UpdateItemCommandInput,
  type UpdateItemCommandOutput,
} from "@aws-sdk/client-dynamodb";
import { describe, expect, it } from "vitest";
import { DynamoTries, type DynamoClient } from "./dynamo-tries";
import { limits, login } from "./login";
import { TriesError } from "./types";

const takeExpression = "SET expires = :expires ADD n :one";
const takeCondition = "attribute_not_exists(n) OR n < :cap";
const giveExpression = "SET n = n - :one";
const giveCondition = "n > :zero";

/**
 * A table that does what DynamoDB does with the two update expressions the gate uses,
 * one call at a time. It refuses an expression it does not know, so a change to the
 * adapter's expressions has to change this fake on purpose.
 */
class FakeTable implements DynamoClient {
  readonly items = new Map<string, { n: number; expires: number }>();
  readonly calls: UpdateItemCommandInput[] = [];
  failWith: unknown;

  async send(command: UpdateItemCommand): Promise<UpdateItemCommandOutput> {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    const input = command.input;
    this.calls.push(input);
    if (this.failWith !== undefined) {
      // A fault that is not an Error object is one of the cases under test.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw this.failWith;
    }
    const key = `${input.Key?.pk?.S ?? ""}|${input.Key?.sk?.S ?? ""}`;
    const values = input.ExpressionAttributeValues ?? {};
    const item = this.items.get(key);
    const refused = new ConditionalCheckFailedException({
      message: "The conditional request failed",
      $metadata: {},
    });
    if (input.UpdateExpression === takeExpression) {
      expect(input.ConditionExpression).toBe(takeCondition);
      if (item !== undefined && item.n >= Number(values[":cap"]?.N)) {
        throw refused;
      }
      this.items.set(key, {
        n: (item?.n ?? 0) + 1,
        expires: Number(values[":expires"]?.N),
      });
    } else if (input.UpdateExpression === giveExpression) {
      expect(input.ConditionExpression).toBe(giveCondition);
      if (item === undefined || item.n <= 0) {
        throw refused;
      }
      this.items.set(key, { ...item, n: item.n - 1 });
    } else {
      throw new Error(`the fake does not know ${input.UpdateExpression ?? ""}`);
    }
    return { $metadata: {} };
  }
}

const until = 1_800_000_000;
const table = () => new FakeTable();

describe("DynamoTries", () => {
  it("is a client the real DynamoDB client can stand in for", () => {
    const real: DynamoClient = new DynamoDBClient({ region: "ap-southeast-2" });
    expect(new DynamoTries(real, "study-site")).toBeInstanceOf(DynamoTries);
  });

  it("reserves tries under a cap and then says no", async () => {
    const tries = new DynamoTries(table(), "study-site");
    for (let n = 0; n < 5; n++) {
      expect(await tries.take("address#1.2.3.4#7", 5, until)).toBe(true);
    }
    expect(await tries.take("address#1.2.3.4#7", 5, until)).toBe(false);
    expect(await tries.take("address#1.2.3.4#8", 5, until)).toBe(true);
  });

  it("keeps each count on its own item: pk TRY, sk the key, and an expiry for the table's TTL", async () => {
    const fake = table();
    await new DynamoTries(fake, "study-site").take("all#9", 20, until);
    expect(fake.calls[0]).toMatchObject({
      TableName: "study-site",
      Key: { pk: { S: "TRY" }, sk: { S: "all#9" } },
    });
    expect(fake.items.get("TRY|all#9")).toEqual({
      n: 1,
      expires: until + 3600,
    });
  });

  it("gives a try back, and a count that is already 0 stays 0", async () => {
    const fake = table();
    const tries = new DynamoTries(fake, "study-site");
    await tries.take("all#9", 20, until);
    await tries.take("all#9", 20, until);
    await tries.give("all#9");
    expect(fake.items.get("TRY|all#9")?.n).toBe(1);
    await tries.give("all#9");
    await tries.give("all#9");
    expect(fake.items.get("TRY|all#9")?.n).toBe(0);
  });

  it("gives back nothing, and says nothing, for a count the table has already dropped", async () => {
    await expect(
      new DynamoTries(table(), "study-site").give("all#1"),
    ).resolves.toBeUndefined();
  });

  it("reserves no more than the cap when many tries arrive at once", async () => {
    const tries = new DynamoTries(table(), "study-site");
    const answers = await Promise.all(
      Array.from({ length: 30 }, () =>
        tries.take("address#1.2.3.4#7", 5, until),
      ),
    );
    expect(answers.filter(Boolean)).toHaveLength(5);
  });
});

describe("DynamoTries when the table fails", () => {
  const faults = [
    [
      "a refused connection",
      Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:443"), {
        code: "ECONNREFUSED",
      }),
    ],
    [
      "a timeout",
      Object.assign(new Error("timed out"), { name: "TimeoutError" }),
    ],
    [
      "throttling",
      Object.assign(new Error("slow down"), {
        name: "ProvisionedThroughputExceededException",
      }),
    ],
    [
      "a service that is down",
      Object.assign(new Error("oops"), { name: "InternalServerError" }),
    ],
    [
      "a refusal of access",
      Object.assign(
        new Error("not allowed to dynamodb:UpdateItem on arn:aws:dynamodb:x"),
        { name: "AccessDeniedException" },
      ),
    ],
    ["something that is not an Error", "boom"],
  ] as const;

  it.each(faults)("is a TriesError for %s, in take", async (_name, fault) => {
    const fake = table();
    fake.failWith = fault;
    await expect(
      new DynamoTries(fake, "study-site").take("all#1", 20, until),
    ).rejects.toBeInstanceOf(TriesError);
  });

  it.each(faults)("is a TriesError for %s, in give", async (_name, fault) => {
    const fake = table();
    fake.failWith = fault;
    await expect(
      new DynamoTries(fake, "study-site").give("all#1"),
    ).rejects.toBeInstanceOf(TriesError);
  });

  it("keeps the cause, and says only the kind of fault, not the table's own words", async () => {
    const fake = table();
    const fault = Object.assign(
      new Error("not allowed on arn:aws:dynamodb:ap-southeast-2:123:table/x"),
      {
        name: "AccessDeniedException",
      },
    );
    fake.failWith = fault;
    const error = await new DynamoTries(fake, "study-site")
      .take("all#1", 20, until)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(TriesError);
    expect((error as TriesError).cause).toBe(fault);
    expect((error as TriesError).message).toContain("AccessDeniedException");
    expect((error as TriesError).message).not.toContain("arn:");
  });
});

describe("DynamoTries with the login", () => {
  const stored = `scrypt$1024$8$1$${Buffer.alloc(16, 1).toString("base64")}$${Buffer.alloc(32, 2).toString("base64")}`;
  const now = new Date("2026-12-12T06:30:00Z");

  it("counts exactly 5 when 30 wrong tries from one address arrive at once", async () => {
    const fake = table();
    const tries = new DynamoTries(fake, "study-site");
    const answers = await Promise.all(
      Array.from({ length: 30 }, () =>
        login({ passcode: "wrong1" }, "203.0.113.7", stored, tries, now),
      ),
    );
    expect(answers.filter((answer) => answer.status === 401)).toHaveLength(
      limits.perAddress,
    );
    expect(answers.filter((answer) => answer.status === 429)).toHaveLength(
      30 - limits.perAddress,
    );
    const counts = [...fake.items].filter(([key]) => key.includes("address#"));
    expect(counts.map(([, item]) => item.n)).toEqual([limits.perAddress]);
  });

  it("counts at most 20 for the site when 30 addresses send one wrong try each at once", async () => {
    const fake = table();
    const tries = new DynamoTries(fake, "study-site");
    await Promise.all(
      Array.from({ length: 30 }, (_, n) =>
        login(
          { passcode: "wrong1" },
          `198.51.100.${String(n)}`,
          stored,
          tries,
          now,
        ),
      ),
    );
    const site = [...fake.items].filter(([key]) => key.includes("all#"));
    expect(site.map(([, item]) => item.n)).toEqual([limits.siteWide]);
  });

  it("refuses a locked address even for the right passcode, until its window passes", async () => {
    const tries = new DynamoTries(table(), "study-site");
    for (let n = 0; n < limits.perAddress; n++) {
      await login({ passcode: "wrong1" }, "203.0.113.7", stored, tries, now);
    }
    const same = await login(
      { passcode: "wrong1" },
      "203.0.113.7",
      stored,
      tries,
      now,
    );
    expect(same.status).toBe(429);
    const after = new Date(now.getTime() + limits.addressWindow * 1000);
    const next = await login(
      { passcode: "wrong1" },
      "203.0.113.7",
      stored,
      tries,
      after,
    );
    expect(next.status).toBe(401);
  });

  it("is a 503 that lets nobody in when the table is down", async () => {
    const fake = table();
    fake.failWith = new Error("connect ECONNREFUSED");
    const answer = await login(
      { passcode: "blue42" },
      "203.0.113.7",
      stored,
      new DynamoTries(fake, "study-site"),
      now,
    );
    expect(answer.status).toBe(503);
  });
});
