import type { Route } from "../route";

/**
 * Whether a waiting version of the app may be applied (the page reloads) on this screen. It
 * may only on Home: a reload in the middle of a session, a look at a slide, or the start of
 * one would break what the person is doing (design 5.3). Pure.
 */
export function mayApplyUpdate(route: Route): boolean {
  return route.kind === "home";
}
