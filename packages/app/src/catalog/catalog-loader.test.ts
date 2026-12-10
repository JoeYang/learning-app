import { describe, expect, it, vi } from "vitest";
import { ContentError, type ContentSource } from "../content/source";
import { MemoryStore } from "../store/memory-store";
import { deckManifest } from "../testing/fixtures";
import { feedOf, indexOf, progressOf, topicsOf } from "../testing/offline";
import type { CatalogData } from "./catalog";
import {
  catalogDeps,
  createCatalogLoader,
  type CatalogServices,
} from "./catalog-loader";
import { loadCatalog } from "./catalog";

type Loaded = Exclude<CatalogData, { status: "loading" }>;

const failed = (route: "items" | "topics" | "progress"): Loaded => ({
  status: "failed",
  route,
  error: new ContentError("status", `failed: ${route}`, { status: 503 }),
});

/** A load whose answers the test gives by hand, one for each time it is called. */
function handLoad() {
  const pending: ((answer: Loaded) => void)[] = [];
  const load = vi.fn(
    () =>
      new Promise<Loaded>((resolve) => {
        pending.push(resolve);
      }),
  );
  return { load, answer: (n: number, value: Loaded) => pending[n]?.(value) };
}

/** Lets the promises that are settled run their callbacks. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createCatalogLoader", () => {
  it("is loading, then the answer, and tells its listeners each time", async () => {
    const { load, answer } = handLoad();
    const loader = createCatalogLoader(load);
    const heard = vi.fn();
    loader.subscribe(heard);
    expect(loader.snapshot()).toEqual({ status: "loading" });
    loader.start();
    answer(0, failed("items"));
    await settle();
    expect(loader.snapshot()).toMatchObject({
      status: "failed",
      route: "items",
    });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("loads once however often it is started, as a strict-mode effect runs twice", () => {
    const { load } = handLoad();
    const loader = createCatalogLoader(load);
    loader.start();
    loader.start();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("goes back to loading on retry, tells its listeners, and loads again", async () => {
    const { load, answer } = handLoad();
    const loader = createCatalogLoader(load);
    loader.start();
    answer(0, failed("topics"));
    await settle();
    const heard = vi.fn();
    loader.subscribe(heard);
    loader.retry();
    expect(loader.snapshot()).toEqual({ status: "loading" });
    expect(heard).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(2);
    answer(1, failed("progress"));
    await settle();
    expect(loader.snapshot()).toMatchObject({ route: "progress" });
  });

  it("does not hear an answer of an earlier load that comes after a retry", async () => {
    const { load, answer } = handLoad();
    const loader = createCatalogLoader(load);
    loader.start();
    loader.retry();
    answer(1, failed("progress"));
    await settle();
    answer(0, failed("items"));
    await settle();
    expect(loader.snapshot()).toMatchObject({ route: "progress" });
  });

  it("does not tell a listener that has left", async () => {
    const { load, answer } = handLoad();
    const loader = createCatalogLoader(load);
    const heard = vi.fn();
    const leave = loader.subscribe(heard);
    loader.start();
    leave();
    answer(0, failed("items"));
    await settle();
    expect(heard).not.toHaveBeenCalled();
  });
});

describe("catalogDeps: what the catalog reads from the services", () => {
  const a = deckManifest({ id: "a", title: "Item a" });
  const network: ContentSource = {
    feed: () => Promise.resolve(feedOf(1, [])),
    items: () => Promise.resolve(indexOf([a])),
    topics: () => Promise.resolve(topicsOf([["t", ["a"]]])),
    progress: () => Promise.resolve({ progress: [] }),
    entry: () => Promise.reject(new Error("not used")),
  };

  it("reads the saved source's answers, with their copy mark, and the outbox's waiting dones, from the offline layer", async () => {
    const services: CatalogServices = {
      source: network,
      store: Promise.resolve(new MemoryStore()),
      offline: {
        source: {
          answers: {
            items: () =>
              network.items().then((value) => ({ value, fromCopy: false })),
            topics: () =>
              network.topics().then((value) => ({ value, fromCopy: true })),
            progress: () =>
              Promise.resolve({ value: progressOf([]), fromCopy: false }),
          },
        },
        waitingDone: () => Promise.resolve(["a"]),
      },
    };
    const data = await loadCatalog(catalogDeps(services));
    expect(data).toMatchObject({ status: "ready", fromCopy: true });
    expect(data.status === "ready" && data.catalog.topics[0]?.done).toBe(1);
  });

  it("reads the plain source, all fresh, with no done waiting, when there is no offline layer", async () => {
    const data = await loadCatalog(
      catalogDeps({
        source: network,
        store: Promise.resolve(new MemoryStore()),
      }),
    );
    expect(data).toMatchObject({ status: "ready", fromCopy: false });
    expect(data.status === "ready" && data.catalog.topics[0]?.done).toBe(0);
  });
});
