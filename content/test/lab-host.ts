import type { Browser, Locator, Page } from "playwright";

/**
 * A page that holds the lab as the app does (one `sandbox="allow-scripts"` frame from a `blob:`
 * URL) and keeps every message that the frame posts, as the kit's template tests do.
 */
const HOST = `<!doctype html><html><body style="margin:0"><iframe id="item" sandbox="allow-scripts" style="border:0;width:100vw;height:100vh"></iframe>
<script>
window.__messages = [];
var frame = document.getElementById("item");
window.addEventListener("message", function (event) {
  if (event.source === frame.contentWindow) window.__messages.push(event.data);
});
window.__load = function (html) {
  return new Promise(function (resolve) {
    frame.addEventListener("load", resolve, { once: true });
    frame.src = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  });
};
window.__start = function (message) { frame.contentWindow.postMessage(message, "*"); };
</script></body></html>`;

export interface Posted {
  type: string;
  at?: number;
  q?: string;
  choice?: number;
  correct?: boolean;
  firstTry?: boolean;
}

/** Opens the lab in a frame, as the app does. It gets no start until the test sends one. */
export async function openLab(
  browser: Browser,
  html: string,
  size = { width: 1280, height: 800 },
) {
  const page: Page = await browser.newPage({ viewport: size });
  await page.route("https://lab-host.invalid/", (route) =>
    route.fulfill({ contentType: "text/html", body: HOST }),
  );
  await page.goto("https://lab-host.invalid/");
  await page.evaluate(`window.__load(${JSON.stringify(html)})`);
  const lab = page.frameLocator("#item");
  const posted = () => page.evaluate<Posted[]>("window.__messages");
  const of = (type: string) => async () =>
    (await posted()).filter((m) => m.type === type);
  const step = (n: number) => lab.locator(`[data-step="${String(n)}"]`);
  return {
    page,
    lab,
    step,
    posted,
    answers: of("answer"),
    progress: async () => (await of("progress")()).map((m) => m.at),
    done: of("done"),
    start: (at: number, theme = "day", extra: object = {}) =>
      page.evaluate(
        `window.__start(${JSON.stringify({ bridge: 1, type: "start", at, theme, ...extra })})`,
      ),
    answer: (n: number, choice: number) =>
      step(n).locator("[data-study-choice]").nth(choice).click(),
    next: () => lab.locator("[data-study-next]").click(),
    back: () => lab.locator("#back").click(),
    setSlider: (id: string, value: number) =>
      lab.locator(`#${id}`).evaluate((el, v) => {
        const input = el as unknown as {
          value: string;
          dispatchEvent(e: unknown): void;
        };
        input.value = String(v);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }, value),
  };
}

/** Whether an element lies wholly inside the frame's window. */
export const inView = (locator: Locator) =>
  locator.evaluate((el) => {
    const box = (
      el as unknown as {
        getBoundingClientRect(): { top: number; bottom: number };
      }
    ).getBoundingClientRect();
    const height = (globalThis as unknown as { innerHeight: number })
      .innerHeight;
    return box.top >= 0 && box.bottom <= height;
  });
