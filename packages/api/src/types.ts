/**
 * Every status the API may answer with. 403 is not one of them: CloudFront turns a
 * 403 into the login page, so a 403 from the API would show a person the login page
 * in place of the reason. A refused owner token is a 401 for the same reason. 409 is for
 * a write that the stored state refuses: an old item version, or a topics revision that moved.
 */
export const statuses = [
  200, 400, 401, 404, 405, 409, 415, 429, 500, 503,
] as const;

export type Status = (typeof statuses)[number];

/** What a route says back: a status and a JSON object. */
export interface Answer {
  readonly status: Status;
  readonly body: Readonly<Record<string, unknown>>;
}

/** A request the gate has read and checked. */
export interface Request {
  readonly method: string;
  readonly path: string;
  /** Header names in lower case. */
  readonly headers: Readonly<Record<string, string>>;
  /** The "name=value" cookies the browser sent. */
  readonly cookies: readonly string[];
  /** The query string, by name: only the values that are text. */
  readonly query: Readonly<Record<string, string>>;
  /** The JSON object of a POST. Absent for any other method. */
  readonly body?: Readonly<Record<string, unknown>>;
}

/** The routes behind the gate. They only see a request the gate let through. */
export type Routes = (request: Request) => Promise<Answer>;

/** What a Lambda function URL (payload format 2.0) expects back. */
export interface LambdaUrlResponse {
  readonly statusCode: Status;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly cookies?: readonly string[];
}

/** The counts of wrong tries could not be read or written. */
export class TriesError extends Error {
  override name = "TriesError";
}

/**
 * The counts of wrong tries. Each count has a key and a cap. A try is reserved before
 * the passcode is checked, so tries that arrive at once cannot go past the cap.
 */
export interface Tries {
  /**
   * Reserve one try under this key, but only if fewer than `cap` are reserved.
   * `until` is when the key's window ends, in epoch seconds; the store may drop the
   * count some time after that. Answers false when the cap has been reached.
   */
  take(key: string, cap: number, until: number): Promise<boolean>;
  /** Give one reserved try back. A count that is already 0 stays 0. */
  give(key: string): Promise<void>;
}

/** What the gate reads from Parameter Store. */
export interface Settings {
  /** The site's domain, such as d111.cloudfront.net. */
  readonly domain: string;
  readonly keyPairId: string;
  /** The PEM private key that signs the cookies. */
  readonly signingKey: string;
  /** The salted scrypt hash of the passcode, or null before one is set. */
  readonly passcodeHash: string | null;
  /**
   * The SHA-256 of the owner token, as 64 hex digits in lower case, or null before one
   * is set (or when the stored value is damaged). Without it every owner route is a 503.
   */
  readonly ownerTokenHash: string | null;
}
