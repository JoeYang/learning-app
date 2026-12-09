import { topicsIndexSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { getTopics } from "../topics";
import { breakTable, ownerWorld, putTopic } from "../testing/owner-world";
import { sampleTopic } from "../testing/sample";
import { getOwnerTopics } from "./topics";

describe("GET /api/owner/topics", () => {
  it("answers an empty list before any topic is published", async () => {
    const w = ownerWorld();
    expect(await getOwnerTopics(w.deps)).toEqual({
      status: 200,
      body: { topics: [] },
    });
  });

  it("answers the live topics as the app gets them: whole, in order, with no retired one", async () => {
    const w = ownerWorld();
    await putTopic(
      w.store,
      sampleTopic({ id: "c-1" }),
      "2026-12-04T08:00:00.000Z",
    );
    await putTopic(
      w.store,
      sampleTopic({ id: "a-1" }),
      "2026-12-06T08:00:00.000Z",
    );
    await putTopic(
      w.store,
      sampleTopic({ id: "b-1" }),
      "2026-12-05T08:00:00.000Z",
    );
    await putTopic(
      w.store,
      sampleTopic({ id: "old-1", version: 3 }),
      "2026-12-01T08:00:00.000Z",
    );
    await w.store.retireTopic("old-1", "2026-12-02T08:00:00.000Z");
    const answer = await getOwnerTopics(w.deps);
    expect(answer.status).toBe(200);
    expect(
      topicsIndexSchema.parse(answer.body).topics.map((t) => t.topic.id),
    ).toEqual(["c-1", "b-1", "a-1"]);
    expect(answer).toEqual(await getTopics({ store: w.study, log: w.log }));
  });

  it("is a 503 when the table is down, and says nothing of the fault", async () => {
    const w = ownerWorld();
    breakTable(w.fake);
    const answer = await getOwnerTopics(w.deps);
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(w.log).toHaveBeenCalledWith(
      "the study store failed",
      expect.anything(),
    );
  });
});
