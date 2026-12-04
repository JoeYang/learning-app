import { StudyError } from "./types";

const LOOPBACK = /^(?:localhost|\[::1\]|127(?:\.\d{1,3}){3})$/;

/**
 * Checks the address of the site and answers its origin (`https://host[:port]`). It must be
 * https, or http on this machine (for a test or a local run). It has no path, no query, no
 * fragment and no user name, so that the cookies and the token can only go to one place.
 * The message never repeats the address, in case it holds a password.
 */
export function checkSite(input: string): string {
  const fail = (why: string): never => {
    throw new StudyError(
      "config",
      `the site address ${why}. Use the form https://<host>, with no path, no query and no user name.`,
    );
  };
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return fail("is not a valid address");
  }
  if (url.username !== "" || url.password !== "") {
    return fail("has a user name or a password in it");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return fail("is not an https address");
  }
  if (url.protocol === "http:" && !LOOPBACK.test(url.hostname)) {
    return fail("is plain http, which is allowed only on this machine");
  }
  if (
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== "" ||
    input.includes("?") ||
    input.includes("#")
  ) {
    return fail("has a path, a query or a fragment");
  }
  return url.origin;
}

/** True when the address is one on this machine, such as `http://127.0.0.1:3000/x`. */
export function isLoopbackUrl(input: string): boolean {
  try {
    return LOOPBACK.test(new URL(input).hostname);
  } catch {
    return false;
  }
}
