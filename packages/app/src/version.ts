/**
 * The name of the build the page runs (`APP_BUILD`, or the time of the build). The test runner
 * does not define it, so a plain `dev` stands in.
 */
export const appVersion: string =
  typeof __APP_VERSION__ === "undefined" ? "dev" : __APP_VERSION__;
