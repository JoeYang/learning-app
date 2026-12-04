import {
  OWNER_TOKEN_HEADER,
  resultsPageSchema,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { answerEvent, idN, minutesPast9 } from "./events";
import { FakeApi } from "./fake-api";

let fake: FakeApi;
beforeEach(async () => {
  fake = await FakeApi.start({ pageSize: 3 });
});
afterEach(async () => {
  await fake.stop();
});

const cookie = (): string =>
  Object.entries(fake.cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");

function get(path: string): Promise<Response> {
  return fetch(`${fake.url}${path}`, {
    headers: { cookie: cookie(), [OWNER_TOKEN_HEADER]: fake.token },
  });
}

describe("GET /api/owner/results", () => {
  const seed = (): StudyEvent[] => {
    const events = [5, 1, 3, 2, 4, 6, 7].map((n) =>
      answerEvent({ id: idN(n), received: minutesPast9(n) }),
    );
    fake.store.events.push(...events);
    return events;
  };

  it("answers an empty page when there are no events", async () => {
    const page = resultsPageSchema.parse(
      await (await get("/api/owner/results")).json(),
    );
    expect(page).toEqual({ events: [], next: null });
  });

  it("answers the events oldest first, a page at a time, with a cursor to the next", async () => {
    seed();
    const first = resultsPageSchema.parse(
      await (await get("/api/owner/results")).json(),
    );
    expect(first.events.map((e) => e.id)).toEqual([idN(1), idN(2), idN(3)]);
    expect(first.next).toBe(`${minutesPast9(3)}#${idN(3)}`);
    const second = resultsPageSchema.parse(
      await (
        await get(
          `/api/owner/results?after=${encodeURIComponent(first.next ?? "")}`,
        )
      ).json(),
    );
    expect(second.events.map((e) => e.id)).toEqual([idN(4), idN(5), idN(6)]);
    const third = resultsPageSchema.parse(
      await (
        await get(
          `/api/owner/results?after=${encodeURIComponent(second.next ?? "")}`,
        )
      ).json(),
    );
    expect(third.events.map((e) => e.id)).toEqual([idN(7)]);
    expect(third.next).toBeNull();
  });

  it("starts at `since`, by the server's time", async () => {
    seed();
    const page = resultsPageSchema.parse(
      await (
        await get(
          `/api/owner/results?since=${encodeURIComponent(minutesPast9(6))}`,
        )
      ).json(),
    );
    expect(page.events.map((e) => e.id)).toEqual([idN(6), idN(7)]);
  });

  it("keeps `since` when a cursor is given, as the API does", async () => {
    seed();
    const cursor = encodeURIComponent(`${minutesPast9(2)}#${idN(2)}`);
    const since = encodeURIComponent(minutesPast9(1));
    const page = resultsPageSchema.parse(
      await (
        await get(`/api/owner/results?since=${since}&after=${cursor}`)
      ).json(),
    );
    expect(page.events.map((e) => e.id)).toEqual([idN(3), idN(4), idN(5)]);
  });

  it("orders events with the same time by id", async () => {
    fake.store.events.push(
      answerEvent({ id: idN(9), received: minutesPast9(1) }),
      answerEvent({ id: idN(8), received: minutesPast9(1) }),
    );
    const page = resultsPageSchema.parse(
      await (await get("/api/owner/results")).json(),
    );
    expect(page.events.map((e) => e.id)).toEqual([idN(8), idN(9)]);
  });

  it.each(["?since=yesterday", "?after=nope", "?other=1"])(
    "answers 400 to the query %s",
    async (query) => {
      expect((await get(`/api/owner/results${query}`)).status).toBe(400);
    },
  );
});
