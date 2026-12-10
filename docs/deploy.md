# Deploy

One command puts the site on AWS, in Sydney, and shows every step before it changes anything. This is amanda-study's infrastructure and deploy rebuilt in TypeScript, with three changes (below). The Terraform is in `infra/`. The command is in `tools/src/deploy/`.

```
npm run deploy -- --profile deploy --dry-run   # shows every step; changes nothing on AWS
npm run deploy -- --profile deploy             # the same, then asks "Apply this plan? [y/N]"
```

Nothing here has run against real AWS. The code and the Terraform are tested against fakes and with `terraform validate`. The first real deploy is the person's to run: see [What only the person can run](#what-only-the-person-can-run).

## The picture

```
iPhone ── HTTPS ──► CloudFront ── signed cookies? ── no ──► 403 ──► /login.html (open to all)
                       │ yes
        ┌──────────────┼───────────────────────┐
        ▼              ▼                       ▼
  default, /items/*   /api/*               /api/login (open)
        │              │                       │
        ▼              ▼                       ▼
   S3 (private)     Lambda (packages/api) ◄─────┘
                       ├──► DynamoDB   the gate's wrong tries, events, items, topics
                       ├──► Parameter Store   passcode hash, owner token hash, signing key, site
                       ├──► S3   items/ (read and write, owner API only)
                       └──► Polly   speech (owner API only)
```

| Part                                         | Made by            | What it is                                                                                                                               |
| -------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| S3 bucket                                    | `infra/storage.tf` | Private. Named `learning-app-<account id>`. Only this CloudFront distribution may read or list it.                                       |
| DynamoDB table                               | `infra/storage.tf` | `learning-app`, on demand. Keys `pk` and `sk`. TTL on `expires`. Point-in-time recovery on.                                              |
| Lambda                                       | `infra/api.tf`     | `learning-app-api`, Node 26 (`nodejs26.x`, the major in `.nvmrc`), the code of `packages/api`. Reached only by CloudFront.               |
| Lambda role                                  | `infra/api.tf`     | Under the IAM path `/deploy/`, with the boundary `DeployRoleBoundary`. Rights listed below.                                              |
| CloudFront                                   | `infra/edge.tf`    | The gate. Its own `*.cloudfront.net` address and certificate.                                                                            |
| `site` parameter                             | `infra/outputs.tf` | `/learning-app/site`: the address and the id of the public key. Not a secret.                                                            |
| Signing key, passcode hash, owner token hash | the deploy command | `/learning-app/signing-key`, `/learning-app/passcode-hash` and `/learning-app/owner-token-hash`, SecureStrings. Never made by Terraform. |

## What is gated and what is open

| Address         | Needs the cookies | Served from | Headers                                                                 |
| --------------- | ----------------- | ----------- | ----------------------------------------------------------------------- |
| `/login.html`   | no                | S3          | the site policy                                                         |
| `/api/login`    | no                | Lambda      | the site policy                                                         |
| `/api/*`        | yes               | Lambda      | the site policy                                                         |
| `/items/*`      | yes               | S3          | the items policy: also `Content-Security-Policy: sandbox allow-scripts` |
| everything else | yes               | S3          | the site policy                                                         |

Only `/login.html` and `/api/login` are open. Without the four signed cookies, CloudFront answers 403 for every other address and shows `/login.html` in its place (never kept: TTL 0). Our own code never answers 403, so a 403 always means "no cookies". After a right passcode, the login page reloads the address that it was shown at, which the cookies now let through. Only a page opened as `/login.html` itself goes to `/`. See [gate.md](gate.md) for the cookies and the login rules.

The site policy sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, HSTS for a year, and `X-Robots-Tag: noindex, nofollow`.

**The spike.** Publish also builds `tools/spike`, a throwaway page for the iPhone checks R1 to R4, and uploads it to `/spike/` (gated like the rest, and not part of the app). The page is `/spike/index.html`. The checks are in [spike-checklist.md](spike-checklist.md).

## Three changes from amanda-study

1. **The frame header is `SAMEORIGIN`, not the deny setting.** The app frames its own pages (the items). A page on another site still cannot frame ours.
2. **`/items/*` has `Content-Security-Policy: sandbox allow-scripts`.** An item is a page that a feature made. It runs its scripts but gets an opaque origin: no cookies, no storage, no access to the app's pages. If the login page is shown in place of an item, it sees that its `window.origin` is `"null"` and moves to `/login.html`, which has no sandbox.
3. **The Lambda may write and read objects under `items/`, and nothing else in S3.** Its S3 rights are `s3:PutObject` and `s3:GetObject` on `<bucket>/items/*`: a publish writes an item's `manifest.json` and signs a form for its entry file, and a confirm reads back what was uploaded. It cannot list the bucket, delete anything, or touch an object outside `items/`. The upload of the app never deletes `items/` or `spike/`: its `aws s3 sync` excludes `items/*` and `spike/*`.

The Lambda role's other rights are its own log group, `GetItem`, `PutItem`, `UpdateItem` and `Query` on the one table, `ssm:GetParameters` on `/learning-app/*`, `kms:Decrypt` only through Parameter Store, and `polly:SynthesizeSpeech` (Polly has no resource to name, so it is on `*`) for the owner API's speech route ([api.md](api.md)). The Lambda's timeout is 25 seconds, so that a speech call (up to 20 seconds) can finish before CloudFront gives up at 30. `tools/src/deploy/infra.test.ts` reads the Terraform as text and fails if any of this is lost: the role path and boundary, the region, `SAMEORIGIN`, the sandbox on `/items/*`, the two S3 rights and no other, Polly, a timeout that leaves room for speech, and a runtime that matches `.nvmrc`.

## How to deploy

First a dry run, then the real run.

```
npm run deploy -- --profile deploy --dry-run
npm run deploy -- --profile deploy
```

The command signs in once with the profile (it asks for an MFA code in your terminal) and gives Terraform and the AWS command line the temporary keys. Then it runs these steps in order. It stops at the first failure and says which step it was. It is safe to run again: what is done is kept.

| Step | What it does                                                                                                                                                                                                            | In a dry run                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 0    | Sign in: `aws configure export-credentials`.                                                                                                                                                                            | A failure is a note; it goes on with the profile alone.                       |
| 1    | Checks: nothing uncommitted (`git status`), and `npm test` passes. It does not run the browser tests: run `npm run e2e:all` before a deploy.                                                                            | Uncommitted files are a note. Failing tests still stop it.                    |
| 2    | The Lambda: esbuild makes one bundle of `packages/api`, fflate zips it to `.deploy/lambda.zip`. The same code gives the same bytes.                                                                                     | Done.                                                                         |
| 3    | The keys: an RSA 2048 pair, made once. The private key goes only to Parameter Store. A laptop that lacks the public half fetches it.                                                                                    | Shows what it would store. Plans with a stand-in public key, then removes it. |
| 4    | Terraform: `init`, `plan` to `.deploy/site.tfplan`, shows the resource lines and the `Plan:` line, asks `Apply this plan? [y/N]`, applies that file.                                                                    | Plans and shows. Never asks or applies.                                       |
| 5    | The passcode: from `.deploy/passcode.txt`, or kept if already set. With neither, a real run stops here and says what to do.                                                                                             | Says so in a note.                                                            |
| 5b   | The owner token: made if its hash is not in Parameter Store yet, and kept if it is, so that a deploy never locks Claude out. See "The owner token".                                                                     | Says what it would do. Makes nothing.                                         |
| 6    | Publish: builds the app and the spike (`npm run spike:build -w tools`), `aws s3 sync` of the app to the bucket (without `items/*` and `spike/*`), `aws s3 sync` of the spike to `spike/`, then an invalidation of `/*`. | Builds, and lists with `--dryrun` what each upload would change.              |
| 7    | The smoke check: what a browser with no cookies gets from the site. See below.                                                                                                                                          | Says what it would check.                                                     |

A dry run ends with `Dry run: nothing was changed on AWS.` and its notes, and leaves no plan file and no stand-in key. It works with a profile that cannot sign in: it notes that and shows the rest as far as it can. Try it with `--profile no-such-profile`.

Only `y` or `yes` applies. Any other answer, an empty line, or the end of input stops with nothing applied. `--yes` skips the question.

**The smoke check** asks for five addresses with no cookies: `/` must be a 403 that shows the login page, `/login.html` must be a 200 with `X-Frame-Options: SAMEORIGIN`, and `/api/ping`, `/items/probe.html` and `/spike/index.html` must be refused. A timeout or a refused connection is a `PROBLEM` line, not a crash. A new CloudFront site can take ten minutes or more to start answering, so a `PROBLEM` straight after the first deploy may only mean "wait". Check again with `npm run deploy -- publish --profile deploy`.

The other actions: `publish` (steps 6 and 7 only), `set-passcode FILE`, `new-keys` and `new-owner-token`. Each takes `--dry-run`. `npm run deploy -- --help` lists them.

Exit codes: 0 done, 1 stopped (`Stopped: ...` on stderr), 2 the command line cannot be run.

## The order of a deploy that takes a route away

One deploy puts the Lambda (step 2) and the app (step 6) on the site together, but a phone keeps the app it has cached until it opens the new one. An old app that is still cached calls a route that the new Lambda no longer has. So a route goes in two deploys: first the app that no longer calls it, then, **only after the phone shows that app build**, the server that no longer has the route.

The feed went this way (#36). The app build of #35 does not call `/api/feed`; the server of #36 has no feed route, no feed tool and no feed schema. **Deploy #36 only after the phone shows the app build of #35.** Before that, an old app that asks for `/api/feed` gets a 404 (`no such address`). The feed records that are stored stay in DynamoDB: there is no migration and no delete.

## The passcode

The passcode is one line, 6 to 200 characters. Only its salted scrypt hash is stored.

1. Write the passcode on one line in `.deploy/passcode.txt`, with an editor. Do not use `echo`: it leaves the passcode in your shell history.
2. Run `npm run deploy -- --profile deploy` (step 5 sets it), or just `npm run deploy -- set-passcode .deploy/passcode.txt --profile deploy`.
3. Delete the file.

To change it, do the same. A new passcode works within five minutes: the Lambda keeps its settings for 300 seconds. Devices that are already logged in stay logged in.

The passcode is never on a command line or in a printed line. It goes to Parameter Store as a hash, through a private temporary file that is removed again, also when a step fails. A file that is empty, short, long, has several lines or is not UTF-8 is refused before AWS is called.

## The owner token

Claude reaches the owner routes (`/api/owner/*`, [api.md](api.md)) with a second secret, the owner token, on top of the cookies. With it Claude needs no AWS keys and no MFA code day to day. The token can only call those routes: it cannot change the infrastructure.

- **Made by the deploy.** Step 5b makes a token when none exists, and keeps the one that does. `npm run deploy -- new-owner-token --profile deploy` makes a new one at any time, and replaces the old.
- **Where it goes.** The token is 32 random bytes in base64url. Only its SHA-256 (hex) is stored in Parameter Store, as the SecureString `/learning-app/owner-token-hash`. The token itself is written to `.deploy/owner-token` (mode 0600, through a temporary file and a rename). The command prints that path, never the token. Neither the token nor its hash is on a command line, in the output or in git: the hash goes by `file://` of a private temporary file, as the passcode's does.
- **Giving it to Claude.** The MCP server ([mcp.md](mcp.md)) reads the token from the environment variable `STUDY_OWNER_TOKEN`. Set it from the file (`STUDY_OWNER_TOKEN="$(cat .deploy/owner-token)"`), never by typing the token on a command line, where the shell would keep it.
- **A replace takes up to 5 minutes.** The Lambda keeps its settings for 300 seconds, so the old token works for up to 5 minutes after a replace, and the new one starts to work within the same time.
- **A hash with no file.** The token cannot be had from its hash. If `.deploy/owner-token` is lost (a new laptop), run `new-owner-token`: the deploy only says so, and changes nothing.
- **A dry run** prints the steps with `…` in place of the values, and writes and stores nothing.

If `new-owner-token` stops after the hash is stored but before the file is in place, the new token is in `.deploy/owner-token.new`, and the command says so: move it to `.deploy/owner-token`.

## New keys

`npm run deploy -- new-keys --profile deploy` makes a new signing key pair. **Every device is logged out** once `deploy` has given CloudFront the new public key, and the passcode must be typed again. The new public key is added before the old one is removed. If `new-keys` stops half way, run it again before anything else. If you deploy from more than one laptop, delete `.deploy/signing-public.pem` on the others after `new-keys`: a laptop that has the file keeps it, and Terraform would put the old public key back. Without the file, the deploy fetches the new one.

## State and secrets

- Terraform's state is local: `infra/terraform.tfstate` (not in git). It holds resource ids and no secret: the signing key and the passcode's hash are put into Parameter Store by the deploy command, never by Terraform. Keep a copy of the file. If it is lost, Terraform no longer knows what it made.
- `.deploy/` (not in git) holds the zip, the plan, the public key, the stand-in key, the passcode file and the owner token (`owner-token`). Nothing in it is needed to run the site; the owner token is what Claude needs to use the owner routes.
- The temporary keys last for one run. The deploy command passes them to Terraform and the AWS command line in their environment and writes them to no file. (The AWS command line keeps its own cache in `~/.aws/cli/cache`, as it always does.)
- The provider is pinned by `infra/.terraform.lock.hcl`. `terraform init -upgrade` is the only thing that moves it.

## Destroy

This deletes the site, its items and its table. There is no undo (the table has point-in-time recovery, which goes with it).

```
aws s3 rm s3://learning-app-<account id> --recursive --profile deploy
eval "$(aws configure export-credentials --profile deploy --format env)"
terraform -chdir=infra destroy \
  -var lambda_zip=$PWD/.deploy/lambda.zip \
  -var signing_public_key_file=$PWD/.deploy/signing-public.pem
aws ssm delete-parameters --profile deploy \
  --names /learning-app/passcode-hash /learning-app/signing-key /learning-app/signing-public /learning-app/owner-token-hash
```

The bucket must be empty first, or the destroy stops. The four parameters are the deploy command's, so Terraform does not remove them.

## What only the person can run

The deploy needs an MFA code and creates things that cost money, so these are the person's to run:

1. **The MFA sign-in.** `aws sts get-caller-identity --profile deploy` asks for the code and prints the role. If it fails, nothing else will work.
2. **The boundary check.** The role must carry `DeployRoleBoundary`, and the boundary must allow what the Lambda uses: `s3:PutObject` and `s3:GetObject` on `items/*` (a publish and its confirm) and `polly:SynthesizeSpeech` (speech). A right that the boundary does not allow is refused with `AccessDenied`, whatever the role says. This shows the policy:
   ```
   B=arn:aws:iam::$(aws sts get-caller-identity --profile deploy --query Account --output text):policy/DeployRoleBoundary
   aws iam get-policy-version --profile deploy --policy-arn "$B" \
     --version-id "$(aws iam get-policy --profile deploy --policy-arn "$B" --query Policy.DefaultVersionId --output text)" \
     --query PolicyVersion.Document
   ```
   Look for `s3:PutObject` and `s3:GetObject` (or `s3:*`) with a resource that covers the bucket's `items/`, and `polly:SynthesizeSpeech` (or `polly:*`). If one is missing, add it to the boundary before the owner API's publish or speech is used. The deploy itself does not depend on it.
3. **The first real deploy.** `npm run deploy -- --profile deploy --dry-run`, read the plan, then `npm run deploy -- --profile deploy`. It stops after Terraform if there is no passcode file: create it (above) and run it again.
4. **Delete the passcode file.** `rm .deploy/passcode.txt`.
5. **Open the address on the iPhone.** The command prints it (`Done: https://....cloudfront.net/`). Log in, close the browser, open it again: you should still be in.

The first real deploy also settles three things that no test can: that CloudFront accepts the cookies as `packages/api` makes them, that DynamoDB accepts the update expressions of the tries, and that the edge shows the login page for a missing cookie. See "Not proven on AWS" in [gate.md](gate.md). A fourth is new here: whether CloudFront puts the items policy's sandbox on the login page that it shows in place of an item. The login page copes either way.
