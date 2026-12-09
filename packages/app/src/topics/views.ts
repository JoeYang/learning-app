import type { Screen } from "@joes-learning-app/schema";
import type { CatalogData } from "../feed/catalog";
import type { CatalogItem, CatalogTopic } from "./types";

/**
 * What the Library and the topic page show, made from the catalog hook's answer by the pure
 * functions of `library.ts` and `topic-page.ts`, so that every rule is tested without a page.
 * The screens only draw them. `loading` and `failed` are the hook's own: no part of the catalog
 * is shown when a route fails.
 */

/** The hook's answer before the catalog is there, or when it could not be had. */
export type NotReady = Exclude<CatalogData, { status: "ready" }>;

/** The Library, from a catalog that loaded. */
export interface LibraryShelves {
  readonly status: "ready";
  /** The catalog is the last fetched copy on the phone: the screen says so. */
  readonly fromCopy: boolean;
  /**
   * The topics made for this screen: those with something left to study in the server's
   * order, then the finished ones, then those with no live item.
   */
  readonly topics: readonly CatalogTopic[];
  /**
   * The topics made for the other screen (`screen`), in the same order. They are folded under
   * that screen's name, and can still be opened.
   */
  readonly folded: {
    readonly screen: Screen;
    readonly topics: readonly CatalogTopic[];
  };
  /**
   * The live items in no topic, in the order of the index: they show under "Other". Each opens
   * as on a topic page: Resume for the half-finished item, else Start.
   */
  readonly other: readonly ItemLink[];
  /** No topic and no item: the Library says that it is empty. */
  readonly empty: boolean;
}

export type LibraryView = NotReady | LibraryShelves;

/** An item of a topic, and how to open it. */
export interface ItemLink {
  readonly item: CatalogItem;
  /**
   * `Resume` for the half-finished item (the current session goes on, at `#/session`), else
   * `Start` (a new session, at `#/start/<item>`), a done item too.
   */
  readonly action: "Resume" | "Start";
  readonly href: string;
}

/** One phase of the topic page: its title, how many of its items are done, and its items. */
export interface TopicPhase {
  readonly title: string;
  readonly done: number;
  readonly total: number;
  readonly items: readonly ItemLink[];
}

/** The topic page, from a catalog that loaded and has the topic. */
export interface TopicPage {
  readonly status: "ready";
  /** The catalog is the last fetched copy on the phone: the screen says so. */
  readonly fromCopy: boolean;
  readonly topic: CatalogTopic;
  /**
   * How much is done ("1 of 3 done"), or null for a topic with no live item, whose `instead`
   * says it once.
   */
  readonly count: string | null;
  /** Where Continue goes (the topic's `continueTarget`), or null when there is none. */
  readonly next: ItemLink | null;
  /** What shows in place of Continue when there is none: why. Null when there is a Continue. */
  readonly instead: string | null;
  /** The phases with a live item, in order, each with its items in order. */
  readonly phases: readonly TopicPhase[];
  /**
   * Says how many items the topic lists that are not in the Library now; null when none, and
   * for a topic with no live item (`instead` says that).
   */
  readonly missing: string | null;
}

/** The topic page: `unknown` when the catalog loaded and has no live topic of that id. */
export type TopicPageView =
  NotReady | { readonly status: "unknown"; readonly id: string } | TopicPage;
