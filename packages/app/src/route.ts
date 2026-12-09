import { slugId } from "@joes-learning-app/schema";

/**
 * The screens of the app. CloudFront has no single-page fallback (an unknown path is a 403 that
 * shows the login page), so the app lives at one address and keeps its screen in the hash.
 */
export type Route =
  | { kind: "home" }
  | { kind: "library" }
  | { kind: "topic"; topic: string }
  | { kind: "progress" }
  | { kind: "settings" }
  | { kind: "start"; item: string }
  | { kind: "session" }
  | { kind: "look"; item: string; slide: number };

const HOME: Route = { kind: "home" };

export const homeHash = () => "#/";
export const libraryHash = () => "#/library";
export const topicHash = (topic: string) =>
  `#/topic/${encodeURIComponent(topic)}`;
export const progressHash = () => "#/progress";
export const settingsHash = () => "#/settings";
export const sessionHash = () => "#/session";
export const startHash = (item: string) =>
  `#/start/${encodeURIComponent(item)}`;
export const lookHash = (item: string, slide: number) =>
  `#/look/${encodeURIComponent(item)}/${String(slide)}`;

/** A tab of the tab bar: the three screens that are not a session. */
export type Tab = "home" | "library" | "progress";

/** The tabs, in their order on the tab bar: each with its id, its words and its address. */
export const TABS: readonly {
  readonly tab: Tab;
  readonly label: string;
  readonly href: () => string;
}[] = [
  { tab: "home", label: "Home", href: homeHash },
  { tab: "library", label: "Library", href: libraryHash },
  { tab: "progress", label: "Progress", href: progressHash },
];

/** A segment of the hash, decoded, or null when it is not valid percent-encoding. */
function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** An item id (or a topic id): a slug, so it is safe in a URL and in the key of a saved record. */
function itemId(segment: string | undefined): string | null {
  if (segment === undefined) return null;
  const decoded = decode(segment);
  if (decoded === null) return null;
  const parsed = slugId.safeParse(decoded);
  return parsed.success ? parsed.data : null;
}

/** A slide number: a whole number, 1 or more, written without a sign or a leading zero. */
function slideNumber(segment: string | undefined): number | null {
  if (segment === undefined || !/^[1-9][0-9]*$/.test(segment)) return null;
  const slide = Number(segment);
  return Number.isSafeInteger(slide) ? slide : null;
}

/**
 * Reads `location.hash`: `#/`, `#/library`, `#/topic/<topic>`, `#/progress`, `#/settings`,
 * `#/start/<item>`, `#/session` or `#/look/<item>/<slide>`. A topic id is a slug, as an item id is.
 * Anything else, a bad item or topic id and a bad slide included, is the home screen.
 */
export function parseHash(hash: string): Route {
  if (!hash.startsWith("#/")) return HOME;
  const parts = hash.slice(2).split("/");
  const [head, first, second] = parts;
  if (head === "session" && parts.length === 1) return { kind: "session" };
  if (head === "library" && parts.length === 1) return { kind: "library" };
  if (head === "topic" && parts.length === 2) {
    const topic = itemId(first);
    return topic === null ? HOME : { kind: "topic", topic };
  }
  if (head === "progress" && parts.length === 1) return { kind: "progress" };
  if (head === "settings" && parts.length === 1) return { kind: "settings" };
  if (head === "start" && parts.length === 2) {
    const item = itemId(first);
    return item === null ? HOME : { kind: "start", item };
  }
  if (head === "look" && parts.length === 3) {
    const item = itemId(first);
    const slide = slideNumber(second);
    return item === null || slide === null
      ? HOME
      : { kind: "look", item, slide };
  }
  return HOME;
}
