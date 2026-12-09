import type {
  Feed,
  ItemsIndex,
  Manifest,
  ProgressIndex,
  TopicsIndex,
} from "@joes-learning-app/schema";

/** Why content could not be had. Each kind has its own words on screen. */
export type ContentErrorKind =
  /** No network: the request never reached a server. */
  | "offline"
  /** The server did not answer in time. */
  | "timeout"
  /** The gate said no (403): the login cookies are missing or have expired. */
  | "signed-out"
  /** 404: the item, or its file, is not there. */
  | "not-found"
  /** Any other answer that is not a success. */
  | "status"
  /** The answer is not what the schema describes: not JSON, or a record the schema refuses. */
  | "invalid"
  /** The entry file is bigger than `ITEM_MAX_BYTES`. */
  | "too-big";

export class ContentError extends Error {
  readonly kind: ContentErrorKind;
  /** The HTTP status, for `status`. */
  readonly status: number | undefined;

  constructor(
    kind: ContentErrorKind,
    message: string,
    options: { status?: number; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "ContentError";
    this.kind = kind;
    this.status = options.status;
  }
}

/** A manifest that has an entry file: every kind but a quiz. */
export type EntryManifest = Extract<Manifest, { entry: string }>;

/**
 * Where the app gets its content: the feed, the items index, the live topics, the progress of
 * each item and the entry file of an item. The HTTP source reads them from the site. T-13 puts
 * saved items in front of it. Every call rejects with a `ContentError`.
 */
export interface ContentSource {
  feed(): Promise<Feed>;
  items(): Promise<ItemsIndex>;
  /** The live topics, `GET /api/topics`. */
  topics(): Promise<TopicsIndex>;
  /** Each item's progress since its latest reset, `GET /api/progress`. */
  progress(): Promise<ProgressIndex>;
  /** The entry file of an item, as a Blob: a page to show in a frame, or audio to play. */
  entry(manifest: EntryManifest): Promise<Blob>;
}

/** One answer, and whether it was the copy on the phone because the network failed. */
export interface Answer<T> {
  readonly value: T;
  readonly fromCopy: boolean;
}

/**
 * The three routes the catalog is loaded from, each answer with whether it was the copy. Each
 * call says it for itself, so that another caller in between cannot change what it says.
 */
export interface CatalogSource {
  items(): Promise<Answer<ItemsIndex>>;
  topics(): Promise<Answer<TopicsIndex>>;
  progress(): Promise<Answer<ProgressIndex>>;
}

/** The catalog's routes of a source with no copy: every answer is fresh. */
export function fromNetwork(
  source: Pick<ContentSource, keyof CatalogSource>,
): CatalogSource {
  const fresh = <T>(value: T): Answer<T> => ({ value, fromCopy: false });
  return {
    items: () => source.items().then(fresh),
    topics: () => source.topics().then(fresh),
    progress: () => source.progress().then(fresh),
  };
}
