import { describe, expect, it, vi } from "vitest";
import { FakeDynamo } from "../testing/fake-dynamo";
import {
  now,
  ownerRequest,
  ownerWorld,
  putTopic,
  table,
} from "../testing/owner-world";
import { sampleManifest, sampleTopic } from "../testing/sample";
import type { OwnerDeps } from "./deps";
import { DynamoOwnerStore } from "./dynamo-owner-store";
import { postRetire } from "./retire";
import { PUBLISH_TOPIC_PATH, postPublishTopic } from "./topics";

const published = "2026-12-04T08:00:00.000Z";

/** A topic of the ids given, one phase for each list. */
const topicOf = (id: string, phases: string[][]) =>
  sampleTopic({
    id,
    phases: phases.map((items, n) => ({ title: `Phase ${String(n)}`, items })),
  });

const publish = (deps: OwnerDeps, topic: unknown) =>
  postPublishTopic(
    ownerRequest("POST", PUBLISH_TOPIC_PATH, { body: { topic } }),
    deps,
  );

/** The live topics that list an item. */
async function holders(store: DynamoOwnerStore, item: string) {
  return (await store.listAllTopics())
    .filter(
      (t) =>
        t.retiredAt === null &&
        t.topic.phases.some((phase) => phase.items.includes(item)),
    )
    .map((t) => t.topic.id);
}

/** A store whose transactions each run the next hook first, as another write that comes between. */
function racingStore(fake: FakeDynamo) {
  const hooks: (() => Promise<unknown>)[] = [];
  const client = {
    async send(command: { constructor: { name: string } }) {
      if (command.constructor.name === "TransactWriteItemsCommand") {
        await hooks.shift()?.();
      }
      return (fake as unknown as { send(c: unknown): Promise<unknown> }).send(
        command,
      );
    },
  };
  const store = new DynamoOwnerStore(client as never, table, vi.fn());
  const deps: OwnerDeps = { store, now: () => now, log: vi.fn() };
  return { deps, hooks };
}

describe("POST /api/owner/topics/publish, with another write at the same moment", () => {
  it("publishes one of two topics that list the same item at once; the other is refused for it", async () => {
    const w = ownerWorld();
    for (const id of ["a-1", "b-1"]) {
      await w.store.putLiveItem(sampleManifest({ id }), published);
    }
    const answers = await Promise.all([
      publish(w.deps, topicOf("one", [["a-1"]])),
      publish(w.deps, topicOf("two", [["b-1", "a-1"]])),
    ]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 400]);
    const refused = answers.find((a) => a.status === 400)?.body;
    expect(JSON.stringify(refused)).toContain(
      'the item \\"a-1\\" is in the live topic',
    );
    expect(await holders(w.store, "a-1")).toHaveLength(1);
  });

  it.each([
    ["the publish first", false],
    ["the retire first", true],
  ])(
    "lets one of a topic publish and a retire of its item at once win (%s): no live topic lists a retired item",
    async (_name, retireFirst) => {
      const w = ownerWorld();
      await w.store.putLiveItem(sampleManifest({ id: "a-1" }), published);
      const calls = [
        () => publish(w.deps, topicOf("one", [["a-1"]])),
        () =>
          postRetire(
            ownerRequest("POST", "/api/owner/retire", { body: { id: "a-1" } }),
            w.deps,
          ),
      ];
      const answers = await Promise.all(
        (retireFirst ? calls.reverse() : calls).map((call) => call()),
      );
      // The loser sees the winner: a 400 for a retired item, or a 409 for a listed one.
      expect(answers.filter((a) => a.status === 200)).toHaveLength(1);
      expect(answers.every((a) => [200, 400, 409].includes(a.status))).toBe(
        true,
      );
      const retired = (await w.store.readItem("a-1"))?.retiredAt !== null;
      const listed = (await holders(w.store, "a-1")).length > 0;
      expect(retired && listed).toBe(false);
      expect(retired || listed).toBe(true);
    },
  );

  it("tries again when the topics revision refused the write, and is a 409 after the third time", async () => {
    const w = ownerWorld();
    await w.store.putLiveItem(sampleManifest({ id: "a-1" }), published);
    w.fake.sent.length = 0;
    w.fake.cancelTransactions = [
      { Code: "None" },
      { Code: "ConditionalCheckFailed" },
    ];
    const answer = await publish(w.deps, topicOf("mine", [["a-1"]]));
    expect(answer.status).toBe(409);
    expect(
      w.fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(3);
  });

  it("is a 503 after one try, and writes nothing, when the table throttles the transaction", async () => {
    const w = ownerWorld();
    await w.store.putLiveItem(sampleManifest({ id: "a-1" }), published);
    w.fake.sent.length = 0;
    w.fake.cancelTransactions = [{ Code: "None" }, { Code: "ThrottlingError" }];
    const answer = await publish(w.deps, topicOf("mine", [["a-1"]]));
    expect(answer.status).toBe(503);
    expect(
      w.fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(1);
    w.fake.cancelTransactions = undefined;
    expect(await w.store.readTopic("mine")).toBeUndefined();
  });

  it("reads and checks again when the topics moved under it, and sees what moved them", async () => {
    const fake = new FakeDynamo(table);
    const writer = new DynamoOwnerStore(fake, table, vi.fn());
    await writer.putLiveItem(sampleManifest({ id: "a-1" }), published);
    const { deps, hooks } = racingStore(fake);
    // Just before the publish writes, another topic takes a-1.
    hooks.push(() => putTopic(writer, topicOf("first", [["a-1"]]), published));
    const answer = await publish(deps, topicOf("second", [["a-1"]]));
    expect(answer.status).toBe(400);
    expect(await holders(writer, "a-1")).toEqual(["first"]);
  });

  it("is a 409 that says to try again after the topics moved three times, and writes nothing", async () => {
    const fake = new FakeDynamo(table);
    const writer = new DynamoOwnerStore(fake, table, vi.fn());
    await writer.putLiveItem(sampleManifest({ id: "a-1" }), published);
    const { deps, hooks } = racingStore(fake);
    // Three times, just before the publish writes, another topic is written (the store does
    // not look at the items of a topic it is given).
    for (const n of ["1", "2", "3"]) {
      hooks.push(() =>
        putTopic(writer, topicOf(`other-${n}`, [[`x-${n}`]]), published),
      );
    }
    const answer = await publish(deps, topicOf("mine", [["a-1"]]));
    expect(answer.status).toBe(409);
    expect(JSON.stringify(answer.body)).toContain("try again");
    expect(hooks).toHaveLength(0);
    expect(await writer.readTopic("mine")).toBeUndefined();
  });
});
