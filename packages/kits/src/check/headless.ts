import { BRIDGE_VERSION, type Manifest } from "@joes-learning-app/schema";
import {
  chromium,
  type Browser,
  type Locator,
  type Page,
  type Request,
} from "playwright";
import { Findings } from "./findings";
import { checkMessage, show } from "./messages";
import type { CheckOptions, CheckProblem } from "./types";

export const DEFAULT_TIMEOUT_MS = 30_000;
export const DEFAULT_MAX_CLICKS = 300;
/** How long the checker waits for something to click, once the item has loaded. */
export const IDLE_MS = 2000;
const POLL_MS = 50;
/** How long one click may wait for its element to be ready (visible, stable, not covered). */
const CLICK_TIMEOUT_MS = 1000;
/** After `study.done()`, how long to wait for an error that follows it. */
const GRACE_MS = 100;

/** A Chromium switch that makes every host name fail to resolve. */
export const NO_DNS = "--host-resolver-rules=MAP * ~NOTFOUND";

/** The page that the item runs under. It is served from an address that never resolves. */
const HOST_URL = "https://item-check.invalid/";
const REPORT = "__studyCheckReport";
const LOAD = "__studyCheckLoad";

/** The click rule. Each screen: the first choice, once; then the first next button. */
const CHOICE = `[data-study-choice]:visible:not([disabled]):not([aria-disabled="true"])`;
const NEXT = `[data-study-next]:visible:not([disabled]):not([aria-disabled="true"])`;

/**
 * The page that holds the item, as the app does: one `<iframe>` with `sandbox="allow-scripts"`
 * that loads the item from a `blob:` URL. A message counts only when its source is that frame,
 * so a frame inside the item cannot speak for it. When the frame has loaded, the page posts it
 * the `start` message, for the first slide in the day theme, as the app does for a new session.
 * It is plain text with its own script, so this package needs no DOM types.
 */
const HOST_PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>item check</title>
<style>html, body { margin: 0; height: 100%; } iframe { border: 0; width: 100%; height: 100%; }</style>
</head><body><iframe id="item" sandbox="allow-scripts"></iframe>
<script>
var frame = document.getElementById("item");
window.addEventListener("message", function (event) {
  if (event.source !== frame.contentWindow) return;
  var text;
  try { text = JSON.stringify(event.data); } catch (error) { text = undefined; }
  window.${REPORT}(text === undefined ? null : text);
});
frame.addEventListener("load", function () {
  if (frame.src.indexOf("blob:") !== 0) return;
  frame.contentWindow.postMessage(
    { bridge: ${String(BRIDGE_VERSION)}, type: "start", at: 1, theme: "day" },
    "*"
  );
});
window.${LOAD} = function (html) {
  frame.src = URL.createObjectURL(new Blob([html], { type: "text/html" }));
};
</script></body></html>`;

type Ending = "done" | "clicks" | "idle" | "timeout";

/**
 * Runs an item in headless Chromium, as the app would, and returns every problem it finds. It
 * checks that the item calls `study.done()` when it is driven by the click rule, that every
 * message it posts is one the schema accepts (with a known bridge version, and an answer only
 * for a question of the manifest), that it throws no error, and that it asks for nothing
 * outside itself. Every request that is not the page itself is aborted and reported.
 *
 * The click rule: on each screen, click the first visible, enabled `[data-study-choice]` once,
 * then the first visible, enabled `[data-study-next]`. Repeat until `study.done()` arrives, or
 * `maxClicks` clicks were made, or nothing could be clicked for two seconds, or `timeoutMs`
 * passed. The browser is always closed.
 */
export async function runHeadless(
  entryHtml: string,
  manifest: Manifest,
  options: CheckOptions = {},
): Promise<CheckProblem[]> {
  let browser: Browser;
  try {
    browser = await chromium.launch({
      headless: true,
      // Every request is aborted by a route. This is a second wall: no name resolves, so a
      // connection that a route does not see (a preconnect, say) has nowhere to go.
      args: [NO_DNS],
      ...(options.executablePath === undefined
        ? {}
        : { executablePath: options.executablePath }),
    });
  } catch (error) {
    return [
      {
        check: "browser",
        message: `Chromium would not start: ${firstLine(error)}. Run "npx playwright install chromium", then check again.`,
      },
    ];
  }
  const findings = new Findings();
  try {
    await runIn(browser, entryHtml, manifest, options, findings);
  } catch (error) {
    findings.add(
      "browser",
      `the headless run failed: ${firstLine(error)}. Check again; if it fails again, run "npx playwright install chromium".`,
    );
  } finally {
    findings.over = true;
    await browser.close().catch(() => undefined);
  }
  return findings.list();
}

async function runIn(
  browser: Browser,
  entryHtml: string,
  manifest: Manifest,
  options: CheckOptions,
  findings: Findings,
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxClicks = options.maxClicks ?? DEFAULT_MAX_CLICKS;
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  const page = await context.newPage();

  // Only the page's own frame may report. The item's frame sees this function too.
  await page.exposeBinding(REPORT, (source, text: unknown) => {
    if (source.frame !== page.mainFrame()) return;
    findings.receive(typeof text === "string" ? text : null);
  });
  await context.route("**/*", async (route) => {
    const request = route.request();
    try {
      if (request.url() === HOST_URL) {
        await route.fulfill({
          status: 200,
          contentType: "text/html; charset=utf-8",
          body: HOST_PAGE,
        });
        return;
      }
      if (!fromHostPage(request, page)) {
        findings.add("runtime", outsideRequest(request.url()));
      }
      await route.abort();
    } catch {
      // The page closed while the request was in flight. Nothing is left to answer.
    }
  });
  await context.routeWebSocket(/.*/, (socket) => {
    findings.add("runtime", outsideRequest(socket.url()));
    socket.close().catch(() => undefined);
  });
  page.on("pageerror", (error) => {
    findings.add(
      "runtime",
      `the item threw an uncaught error: ${firstLine(error)}. Fix it, then check again.`,
    );
  });
  page.on("crash", () => {
    findings.add("runtime", "the page crashed while the item ran.");
  });

  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => {
      resolve("timeout");
    }, timeoutMs);
  });
  const driving = drive(page, entryHtml, findings, maxClicks);
  // If the time cap wins, a hung page may fail this later. Nobody is waiting for it then.
  driving.catch(() => undefined);
  let ending: Ending;
  try {
    ending = await Promise.race([driving, timedOut]);
  } finally {
    clearTimeout(timer);
  }

  if (findings.doneSeen) await sleep(GRACE_MS);
  const ids = manifest.questions?.map((q) => q.id) ?? [];
  for (const text of findings.messages) {
    checkMessage(text, ids, (check, message) => {
      findings.add(check, message);
    });
  }
  if (!findings.doneSeen) {
    findings.add("done", notDone(ending, maxClicks, timeoutMs));
  }
}

/** Loads the item, then clicks through it until it finishes or a cap is reached. */
async function drive(
  page: Page,
  entryHtml: string,
  findings: Findings,
  maxClicks: number,
): Promise<Ending> {
  await page.goto(HOST_URL);
  const loaded = page.waitForEvent("framenavigated", {
    predicate: (frame) =>
      frame !== page.mainFrame() && frame.url().startsWith("blob:"),
  });
  loaded.catch(() => undefined);
  // JSON text is a valid JavaScript string literal, so the item travels as one expression.
  await page.evaluate(`window.${LOAD}(${JSON.stringify(entryHtml)})`);
  await (await loaded).waitForLoadState("load");

  const screen = page.frameLocator("#item");
  const choice = screen.locator(CHOICE).first();
  const next = screen.locator(NEXT).first();
  let clicks = 0;
  let choiceClicked = false;
  let idleSince = Date.now();
  for (;;) {
    if (findings.doneSeen) return "done";
    if (findings.over) return "timeout";
    if (clicks >= maxClicks) return "clicks";
    if (Date.now() - idleSince >= IDLE_MS) return "idle";
    if (!choiceClicked && (await click(choice))) {
      choiceClicked = true;
    } else if (await click(next)) {
      choiceClicked = false;
    } else {
      await sleep(POLL_MS);
      continue;
    }
    clicks += 1;
    idleSince = Date.now();
  }
}

/** Clicks the element when there is one that can be clicked. False when there is not. */
async function click(locator: Locator): Promise<boolean> {
  try {
    if ((await locator.count()) === 0) return false;
    await locator.click({ timeout: CLICK_TIMEOUT_MS });
    return true;
  } catch {
    return false;
  }
}

/** True for a request that the host page itself makes, such as its icon. */
function fromHostPage(request: Request, page: Page): boolean {
  try {
    return request.frame() === page.mainFrame();
  } catch {
    return false;
  }
}

function outsideRequest(url: string): string {
  return `the item asked for ${show(url, 120)} while it ran. An item must work offline and from one file, so remove the request.`;
}

function notDone(ending: Ending, maxClicks: number, timeoutMs: number): string {
  switch (ending) {
    case "clicks":
      return `study.done() was not called after ${String(maxClicks)} clicks. The checker clicks only [data-study-choice] and [data-study-next]. Call study.done() when the last screen is finished.`;
    case "idle":
      return `study.done() was not called, and the checker found nothing to click for ${String(IDLE_MS / 1000)} s. On each screen it clicks the first visible, enabled [data-study-choice], then the first visible, enabled [data-study-next]. Give each screen a [data-study-next] button, and call study.done() on the last one.`;
    default:
      return `study.done() was not called within ${String(timeoutMs / 1000)} s. The item may be stuck in a loop, or it may need more time than the checker gives.`;
  }
}

/** The first line of an error, as one short line with no final full stop. */
function firstLine(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const line = text.split("\n")[0]?.trim() ?? "";
  return show(
    line.replace(/^browserType\.launch: /, "").replace(/\.$/, ""),
    200,
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
