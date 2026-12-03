import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

interface Posted {
  method: string;
  contentType: string | undefined;
  body: string | null;
  hash: string | undefined;
}

type Answer = { status: number; body: unknown } | "no connection";

/**
 * Stands in for the Lambda behind /api/login, and writes down what the page does: every
 * request it makes, what it posts, and any error the browser reports.
 */
async function watch(page: Page) {
  const requests: string[] = [];
  const posts: Posted[] = [];
  const errors: string[] = [];
  let answer: Answer = {
    status: 401,
    body: { error: "that is not the passcode" },
  };

  page.on("request", (request) => {
    requests.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  page.on("console", (message) => {
    // The browser notes every 4xx answer ("Failed to load resource"); a wrong passcode
    // is one. Anything else it reports, such as a blocked file or a script error, is not.
    const noteOfAnAnswer = message.text().startsWith("Failed to load resource");
    if (message.type() === "error" && !noteOfAnAnswer) {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  await page.route("**/api/login", async (route) => {
    const request = route.request();
    const headers = request.headers();
    posts.push({
      method: request.method(),
      contentType: headers["content-type"],
      body: request.postData(),
      hash: headers["x-amz-content-sha256"],
    });
    if (answer === "no connection") {
      await route.abort("connectionrefused");
      return;
    }
    await route.fulfill({
      status: answer.status,
      contentType: "application/json",
      body: JSON.stringify(answer.body),
    });
  });
  return {
    requests,
    posts,
    errors,
    answerWith(next: Answer) {
      answer = next;
    },
  };
}

async function tryPasscode(page: Page, passcode: string) {
  await page.getByLabel("Passcode").fill(passcode);
  await page.getByRole("button", { name: "Open" }).click();
}

test("the page posts the passcode as JSON with the hash of the body, and loads nothing else", async ({
  page,
}) => {
  const seen = await watch(page);
  await page.goto("/login.html");
  await tryPasscode(page, "blue42");
  await expect(page.getByRole("status")).toHaveText(
    "That is not the passcode.",
  );

  expect(seen.posts).toHaveLength(1);
  const [post] = seen.posts;
  expect(post?.method).toBe("POST");
  expect(post?.contentType).toBe("application/json");
  expect(post?.body).toBe('{"passcode":"blue42"}');
  expect(post?.hash).toBe(
    createHash("sha256").update('{"passcode":"blue42"}').digest("hex"),
  );
  // Only the page itself and the login: no style sheet, script, font, icon or picture.
  expect(seen.requests).toEqual(["GET /login.html", "POST /api/login"]);
  expect(seen.errors).toEqual([]);
});

test("the page says plainly that there were too many wrong tries, or that the login is not working", async ({
  page,
}) => {
  const seen = await watch(page);
  await page.goto("/login.html");
  const status = page.getByRole("status");
  const open = page.getByRole("button", { name: "Open" });

  seen.answerWith({ status: 429, body: { error: "too many wrong tries" } });
  await tryPasscode(page, "blue42");
  await expect(status).toHaveText(
    "Too many wrong tries. Wait a while and try again.",
  );
  await expect(open).toBeEnabled();

  seen.answerWith({ status: 503, body: { error: "the login is not working" } });
  await tryPasscode(page, "blue42");
  await expect(status).toHaveText(
    "The login is not working just now. Try again in a moment.",
  );

  seen.answerWith({
    status: 400,
    body: { error: "send the passcode as JSON" },
  });
  await tryPasscode(page, "blue42");
  await expect(status).toHaveText(
    "The login is not working just now. Try again in a moment.",
  );

  seen.answerWith("no connection");
  await tryPasscode(page, "blue42");
  await expect(status).toHaveText("No connection. Try again.");
  await expect(open).toBeEnabled();
  expect(seen.posts).toHaveLength(4);
});

test("a wrong passcode can be tried again", async ({ page }) => {
  const seen = await watch(page);
  await page.goto("/login.html");
  await tryPasscode(page, "nope42");
  await expect(page.getByRole("status")).toHaveText(
    "That is not the passcode.",
  );
  await tryPasscode(page, "blue43");
  await expect.poll(() => seen.posts.length).toBe(2);
  expect(seen.posts[1]?.body).toBe('{"passcode":"blue43"}');
});

test("the page posts nothing when the passcode is empty", async ({ page }) => {
  const seen = await watch(page);
  await page.goto("/login.html");
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page.getByLabel("Passcode")).toBeFocused();
  expect(seen.posts).toEqual([]);
});

test("the right passcode takes the page to the first page of the site", async ({
  page,
}) => {
  const seen = await watch(page);
  seen.answerWith({ status: 200, body: { ok: true } });
  await page.goto("/login.html");
  await tryPasscode(page, "blue42");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Joe's Learning App",
  );
});

test("the page that CloudFront shows in place of another page reloads that page", async ({
  page,
  request,
}) => {
  const html = await (await request.get("/login.html")).text();
  await page.route("**/lessons/one", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: html }),
  );
  const seen = await watch(page);
  seen.answerWith({ status: 200, body: { ok: true } });
  await page.goto("/lessons/one");
  await tryPasscode(page, "blue42");
  await expect
    .poll(
      () => seen.requests.filter((line) => line === "GET /lessons/one").length,
    )
    .toBe(2);
  expect(new URL(page.url()).pathname).toBe("/lessons/one");
});

test("the page that a sandbox gives no origin moves to /login.html, where it can post", async ({
  page,
  request,
}) => {
  const html = await (await request.get("/login.html")).text();
  // The items policy of infra/edge.tf puts this header on everything under /items/*.
  await page.route("**/items/probe.html", (route) =>
    route.fulfill({
      status: 403,
      contentType: "text/html",
      headers: { "content-security-policy": "sandbox allow-scripts" },
      body: html,
    }),
  );
  const seen = await watch(page);
  await page.goto("/items/probe.html");
  await expect(page).toHaveURL(/\/login\.html$/);
  // Now it is the page that is not in a sandbox, and it has the origin of the site.
  expect(await page.evaluate(() => location.origin)).toBe(
    new URL(page.url()).origin,
  );
  expect(seen.requests).toEqual(["GET /items/probe.html", "GET /login.html"]);
  await expect(page.getByLabel("Passcode")).toBeVisible();
});
