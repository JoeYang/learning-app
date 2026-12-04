import { vi } from "vitest";
import { DynamoStore } from "../dynamo-store";
import { DynamoOwnerStore } from "../owner/dynamo-owner-store";
import type { OwnerDeps } from "../owner/deps";
import type { Request } from "../types";
import { FakeDynamo } from "./fake-dynamo";

export const table = "study-site";

/** The server's time in every owner test: when a route reads the clock, this is what it gets. */
export const now = new Date("2026-12-12T06:30:00.000Z");

/** The owner routes on a fake table, with the phone's own store beside them to set up and to look. */
export function ownerWorld() {
  const fake = new FakeDynamo(table);
  // DynamoDB gives a page of up to 1 MB: 501 events of under 1 KB each, as a page asks for.
  fake.pageSize = 1000;
  const log = vi.fn();
  const store = new DynamoOwnerStore(fake, table, log);
  const study = new DynamoStore(fake, table, log);
  const deps: OwnerDeps = { store, now: () => now, log };
  return { fake, store, study, log, deps };
}

/** A request for an owner route, as the gate hands it over after its checks. */
export function ownerRequest(
  method: string,
  path: string,
  options: {
    query?: Record<string, string>;
    body?: Record<string, unknown>;
  } = {},
): Request {
  return {
    method,
    path,
    headers: { "x-forwarded-for": "203.0.113.7" },
    cookies: [],
    query: options.query ?? {},
    ...(options.body === undefined ? {} : { body: options.body }),
  };
}

/** Makes every call to the table fail, as a table that is down would. */
export function breakTable(fake: FakeDynamo): void {
  fake.failWith = new Error("connect ECONNREFUSED");
}
