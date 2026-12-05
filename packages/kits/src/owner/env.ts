import { OwnerError } from "./errors";

/** What the client needs to find the site and to sign in to it. */
export interface OwnerEnv {
  /** The address of the site. It must be https, with no path, query or user name. */
  siteUrl: string;
  /** The passcode of the site, for the login. */
  passcode: string;
  /** The owner token, sent with every call to an owner route. */
  token: string;
}

/** The three variables that set up the client. */
export const ENV_NAMES = [
  "STUDY_SITE_URL",
  "STUDY_PASSCODE",
  "STUDY_OWNER_TOKEN",
] as const;

/**
 * The options of the client, from the environment: `STUDY_SITE_URL`, `STUDY_PASSCODE` and
 * `STUDY_OWNER_TOKEN`. It names every one that is missing or blank, and never repeats a value.
 */
export function fromEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
): OwnerEnv {
  const missing = ENV_NAMES.filter((name) => (env[name] ?? "").trim() === "");
  if (missing.length > 0) {
    throw new OwnerError(
      "config",
      `${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} not set. Set ${missing.length === 1 ? "it" : "them"} and build again. The token is in .deploy/owner-token, and the passcode is the one that you use to sign in to the site.`,
    );
  }
  return {
    siteUrl: env.STUDY_SITE_URL ?? "",
    passcode: env.STUDY_PASSCODE ?? "",
    token: env.STUDY_OWNER_TOKEN ?? "",
  };
}

/** The origin of the site. It must be https, with no path, query, fragment or user name. */
export function checkSite(input: string): string {
  const fail = (why: string): never => {
    throw new OwnerError(
      "config",
      `STUDY_SITE_URL ${why}. Use the form https://<host>, with no path, no query and no user name.`,
    );
  };
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return fail("is not a valid address");
  }
  if (url.protocol !== "https:") return fail("is not an https address");
  if (url.username !== "" || url.password !== "") {
    return fail("has a user name or a password in it");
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
