# The login gate

Only one person can open the site, and the phone stays signed in. This is amanda-study's gate rebuilt in TypeScript (design 5.6): the same behaviour, none of its code. amanda-study's tests were the checklist. The code is in `packages/api`, and the login page is `packages/app/public/login.html`.

```
phone ── HTTPS ──► CloudFront ── has the login cookies? ── no ──► /login.html (open to all)
                       │ yes                                          │ POST /api/login {passcode}
        pages, items   │            /api/*                            ▼
                       ▼              ▼                  Lambda: hash matches, tries not used up
                  S3 (private)    Lambda ──► DynamoDB       ──► four signed cookies, 400 days
                                      └────► Parameter Store (passcode hash, signing key, site)
```

## How it works

- **The gate is CloudFront's.** Without valid signed cookies CloudFront serves nothing but the login page and `/api/login`. None of our code runs for any other request without them.
- **The Lambda sees two kinds of request:** a try at the passcode, and requests from a device that is already in.
- **A right passcode gets four cookies** (`CloudFront-Policy`, `-Signature`, `-Key-Pair-Id`, `-Hash-Algorithm=SHA256`). They last 400 days. An ordinary 200 renews them once the policy cookie is over 30 days old, so a phone in use stays signed in.
- **After a right passcode the login page goes back to where it was.** CloudFront shows it in place of any page that is asked for without the cookies, so it reloads that address (the cookies now let it through). Only `/login.html` itself goes to `/`. The page decides from its own `location.pathname` and nothing else, so no address or query can send a person elsewhere (`e2e/login.spec.ts` tests this).
- **A page under `/items/*` has a sandbox,** so the login page that stands in for one may have an opaque origin (`window.origin` is `"null"`). It could not send its cookies or post to the login, so it moves to `/login.html`, which has none (`e2e/login.spec.ts` tests this).
- **The API never answers 403.** CloudFront turns a 403 into the login page, so a 403 from the API would show a person the login page in place of the reason. `Status` in `types.ts` has no 403, and a line with `@ts-expect-error` in `types.test.ts` makes `npm run typecheck` fail if one is added.

## The code

| File              | Job                                                                                                                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lambda.ts`       | The entry point. `createHandler()` reads `TABLE`, `BUCKET` and `PARAMETER_PREFIX`, makes the clients once, and answers through `respond()`, with the study routes behind it. Export: `handler`. |
| `respond.ts`      | One Lambda URL event in, one answer out: `/api/login`, the routes, cookie renewal, the plain 500, the headers.                                                                                  |
| `request.ts`      | Reads the event and applies the rules for a POST (below). A bad event never throws.                                                                                                             |
| `login.ts`        | One try at the passcode with the two try limits, and the viewer's address.                                                                                                                      |
| `passcode.ts`     | `hashPasscode` and `passcodeMatches`: a salted scrypt hash.                                                                                                                                     |
| `cookies.ts`      | CloudFront's signed cookies, and whether a cookie is old enough to renew.                                                                                                                       |
| `dynamo-tries.ts` | The try counts on DynamoDB.                                                                                                                                                                     |
| `settings.ts`     | Reads the passcode hash, the signing key and the site from Parameter Store.                                                                                                                     |
| `types.ts`        | `Status`, `Answer`, `Request`, `Routes`, `Tries`, `Settings`. `testing/` holds fakes for tests only.                                                                                            |

Other addresses go to `deps.routes` (404 when there are none). `lambda.ts` gives it the study routes of [api.md](api.md): events in, and items, topics and progress out. Later tickets add routes there; they do not touch the gate.

## The rules

**The passcode.** Only a salted scrypt hash is kept: `scrypt$16384$8$1$<salt in base64>$<digest in base64>`, with a fresh 16-byte salt. A passcode must have 6 to 200 characters. The digests are compared in constant time. A stored hash that is damaged, or that asks for a cost outside a fixed range (N 2^10 to 2^15, r 1 to 8, p 1 to 4), matches nothing, never throws, and does not run scrypt, so a bad value in Parameter Store cannot burn CPU.

**Wrong tries.** At most 5 per address in 15 minutes, and at most 20 for the whole site in an hour. The windows are fixed: each starts at a multiple of 15 minutes or of an hour, counted from the epoch. The site cap is what lets a short passcode survive guessing, however many addresses guess.

- A try is **reserved before the passcode is checked**: first for the address, then for the site, each as one conditional write under its cap. Tries that arrive at once cannot pass a cap (amanda-study counted after the check, so they could). If the site is full, the address's try is given back.
- A right passcode gives both tries back. A wrong one keeps them.
- A locked address is refused (429) even with the right passcode, until its window passes. A locked address does not keep counting, so the lock cannot be stretched.
- A body with no string passcode is a 400 and is not counted.
- If the store of counts cannot be read or written, nobody gets in (503).
- The address is `CloudFront-Viewer-Address` without its port (IPv6 too), else the last `X-Forwarded-For` entry, which CloudFront adds and a viewer cannot set. A value that is not an address is `unknown`, and shares one count.

**Every POST** (the login and any route) must pass these rules before it is read further. A POST that fails one gets no cookie.

| Rule                                                                   | Refusal |
| ---------------------------------------------------------------------- | ------- |
| `Content-Type` is `application/json`                                   | 415     |
| an `Origin`, when sent, is `https://<domain>`, the site's own          | 400     |
| the body is at most 64 KiB (counted in bytes, after base64 is decoded) | 400     |
| the body is valid base64 (when the event says so) and valid UTF-8      | 400     |
| `x-amz-content-sha256`, when sent, equals the body's SHA-256 in hex    | 400     |
| the body is a JSON object                                              | 400     |

The cap is 64 KiB unless `deps.bodyCaps` names the exact path with a larger one: that is how `POST /api/owner/publish` takes a manifest of `MANIFEST_MAX_BYTES` ([api.md](api.md)). A route also sees the query string of a GET as `request.query`: the values that are text, by name.

**Every POST client must send `x-amz-content-sha256`.** CloudFront's origin access signs each request to the Lambda function URL, and for a POST it needs the viewer to supply the hash of the body. Without it the Lambda URL refuses the request with a 403, which the edge turns into the login page, so the failure looks like a login page and not like an error. The login page sends it when `crypto.subtle` exists. The MCP server and `npm run study-login` ([mcp.md](mcp.md)) send it on every POST. The value is the lower-case hex SHA-256 of the exact bytes sent: in Node, `createHash("sha256").update(body).digest("hex")`.

**Every answer** is JSON with `cache-control: no-store` and `x-content-type-options: nosniff`, and has no CORS header: the pages and the API share one origin, and no other site may call it.

**A fault inside** is logged and answered with a plain 500 (`something went wrong here; try again in a moment`). It shows nothing of the fault and sets no cookie. A route that answers a status that is not on the list, or something that is not a JSON object, is a 500 too.

## `/api/login`

POST only. The body is `{"passcode": "<text>"}`.

| Status | When                                                                                 | Cookies |
| ------ | ------------------------------------------------------------------------------------ | ------- |
| 200    | the passcode is right: `{"ok": true}`                                                | four    |
| 400    | a POST rule failed, or the body has no string passcode (or one over 200 characters)  | none    |
| 401    | the passcode is wrong (counted)                                                      | none    |
| 405    | the method is not POST                                                               | none    |
| 415    | the content type is not `application/json`                                           | none    |
| 429    | the address or the site has used up its wrong tries                                  | none    |
| 500    | a fault inside                                                                       | none    |
| 503    | no passcode has been set yet; the counts cannot be reached; or the site is not ready | none    |

"The site is not ready" is a 503 from `lambda.ts`, for every request: `TABLE`, `BUCKET` or `PARAMETER_PREFIX` is missing, or Parameter Store cannot be read or holds something that is not valid. It is never kept: the next request asks again.

## The owner token

Every `/api/owner/*` request ([api.md](api.md)) passes the cookie gate first, and then `owner/token.ts` checks a second secret: the owner token, in the header `x-owner-token`. Only Claude's MCP server holds it (design 5.4). It is 32 random bytes in base64url, made by `npm run deploy -- new-owner-token` ([deploy.md](deploy.md)). The Lambda keeps only its SHA-256, in `<PARAMETER_PREFIX>/owner-token-hash`.

| Case                                    | Answer | Counted                        | Log line            |
| --------------------------------------- | ------ | ------------------------------ | ------------------- |
| the token is right                      | passes | no                             | none                |
| no token is stored, or its hash is bad  | 503    | no                             | `no owner token...` |
| the header is missing                   | 401    | yes                            | `no token`          |
| the token is wrong                      | 401    | yes                            | `wrong token`       |
| a cap is reached (the try is not taken) | 429    | no                             | `too many ...`      |
| the store of counts is down             | 503    | no (a try taken is given back) | `the counts ...`    |

- **Constant time.** The token that was sent is hashed with SHA-256 and the two 32-byte digests are compared with `timingSafeEqual`. A token of any length takes the same path. Only the hash is stored, so reading the parameter does not give the token.
- **Limits.** A wrong or missing token takes a try from the same store as the login ([Tries](#the-rules)), in two scopes of its own: at most 5 for an address in 15 minutes and at most 20 for the whole site in an hour. A try is a 401, and once a cap is reached it is a 429. **A right token is never counted and never locked out**, so wrong tokens cannot keep the owner out. A token has 256 bits, so the limits are not what keeps it safe: they keep the noise out of the table and the log.
- **Never 403.** A refusal is a 401, not a 403: CloudFront turns a 403 into the login page, so a 403 would show the person a page that is not the reason.
- **One log line for each refusal:** `an owner request was refused (<reason>) from <address> at <path>`. It never holds the token, anything sent, or a hash. The address is found as the login finds it.
- **Settings are kept 300 seconds,** so a new token works within five minutes of `new-owner-token`, and the old one works for as long.

## Settings and environment

The Lambda needs three environment variables:

| Variable           | Holds                                                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `TABLE`            | the name of the DynamoDB table                                                                                               |
| `BUCKET`           | the name of the S3 bucket whose `items/` the owner API writes and reads ([api.md](api.md)); without it, no request is served |
| `PARAMETER_PREFIX` | the Parameter Store path of the four parameters, such as `/learning-app`                                                     |

and four parameters, read in one call with decryption, and kept for 300 seconds, so a new passcode works within minutes:

| Parameter                             | Holds                                                                                                                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<PARAMETER_PREFIX>/passcode-hash`    | the scrypt hash. Not there yet: no passcode is set and every login is a 503.                                                                                                                            |
| `<PARAMETER_PREFIX>/owner-token-hash` | the SHA-256 of the owner token, as 64 hex digits. Not there, or not 64 hex digits (logged, never with the value): no owner token is accepted and every owner route is a 503; the login is not affected. |
| `<PARAMETER_PREFIX>/signing-key`      | the RSA private key (PEM, PKCS#1 or PKCS#8) that signs the cookies. Only here, never in the repo.                                                                                                       |
| `<PARAMETER_PREFIX>/site`             | JSON: `{"domain": "<lower-case host name>", "keyPairId": "<CloudFront public key id>"}`                                                                                                                 |

`hashPasscode()` (exported by `packages/api`) makes the value of `passcode-hash`. Setting it is the deploy ticket's job: it passes the passcode to `hashPasscode()` and stores only the result.

## What the infrastructure must provide

This is what the Terraform in `infra/` provides (see [deploy.md](deploy.md)); `tools/src/deploy/infra.test.ts` guards the parts that matter.

- **A DynamoDB table** with string keys `pk` and `sk`, and TTL switched on for the attribute `expires`. The gate writes items `pk = TRY`, `sk = <scope>#<window>`, with `n` (the count) and `expires` (epoch seconds).
- **The Lambda's environment:** `TABLE`, `BUCKET` and `PARAMETER_PREFIX`. Runtime `nodejs26.x`. The handler is the `handler` exported by `packages/api/src/lambda.ts`; the packaging step names it.
- **The Lambda's rights:** `dynamodb:GetItem`, `PutItem`, `UpdateItem` and `Query` on that table, `ssm:GetParameters` on the four parameters, decryption of the key that protects them, `s3:PutObject` and `s3:GetObject` on `<bucket>/items/*` for the owner API, and `polly:SynthesizeSpeech` for its speech route.
- **The four parameters,** as above. The signing key's public half is the key CloudFront trusts (a key group with that key pair id).
- **CloudFront forwards** to the Lambda: `CloudFront-Viewer-Address`, `Content-Type`, `Origin` and `x-amz-content-sha256`, and the cookies (at least `CloudFront-Policy`, so a cookie can be renewed).
- **A 403 from the edge is shown as `/login.html`.** This is how a request with no cookies reaches the login page. It is also why the API must never answer 403.
- **`/login.html` and `/api/login` open without cookies.** Every other path needs them.
- **Origin access for the function URL,** with the viewer supplying the body hash (see above).

## Not proven on AWS

amanda-study's AWS side was never fully deployed, and nothing here has run against real AWS yet. The code is tested against fakes: a fake table that applies the two update expressions, a fake Parameter Store, and a public key for the cookies. What is not proven: that CloudFront accepts the cookies as made here, that the update expressions are accepted by DynamoDB, and that the edge shows the login page for a missing cookie. The first real deploy must check those three ([deploy.md](deploy.md) lists what only the person can run).

## Tests

`npm test -w packages/api` (over 300 tests) and `npm run e2e:all -- e2e/login.spec.ts` (the page, in Chromium and WebKit at iPhone and desktop size; `npm run e2e` runs it in Chromium only).

- Every refusal of the login and of a POST has a test, and a sweep sends about thirty refusals and faults and checks that none is a 403.
- Failures: a tries store that is down or fails half-way, Parameter Store that is down or answers badly, malformed bodies, a wrong origin, a damaged stored hash, a key that cannot sign, and wrong tries arriving at once (30 from one address count exactly 5; 30 from 30 addresses count at most 20).
- Every hash and key in the tests is made at run time. None is kept in the repo.
