import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  expect,
  test,
  type FrameLocator,
  type Page,
  type TestInfo,
} from "@playwright/test";

// The narrated deck in the look of its topic, in the frame that the app puts an item in. The
// sample deck is built twice by the build-item command, with --silent, so that no site and no
// passcode are needed: into a folder with a phone topic that lists it, and into one with a desktop
// topic that lists it. The test imports no code of the kits.

const ORIGIN = "https://study.test";
const ROOT = resolve(import.meta.dirname, "..");
const ID = "observer-deck";

type Look = "phone" | "desktop";
const LOOKS: Look[] = ["phone", "desktop"];

/** The page of each build, by the look of its topic. */
const pages = new Map<Look, string>();
let folder: string;
let hostHtml: string;

test.beforeAll(() => {
  test.setTimeout(240_000);
  folder = mkdtempSync(join(tmpdir(), "deck-looks-e2e-"));
  for (const look of LOOKS) {
    const content = join(folder, look, "content");
    mkdirSync(join(content, "topics"), { recursive: true });
    writeFileSync(
      join(content, "topics", `${look}-topic.json`),
      JSON.stringify({
        id: `${look}-topic`,
        version: 1,
        title: `A ${look} topic`,
        summary: "A topic for the tests of the looks of a deck.",
        screen: look,
        phases: [{ title: "Only phase", items: [ID] }],
      }),
    );
    execFileSync(
      process.execPath,
      [
        join(ROOT, "node_modules/tsx/dist/cli.mjs"),
        "packages/kits/src/cli/build-item.ts",
        "packages/kits/src/samples/observer-deck.ts",
        "--silent",
        "--out",
        join(content, ID),
      ],
      { cwd: ROOT, stdio: "pipe" },
    );
    pages.set(look, readFileSync(join(content, ID, "index.html"), "utf8"));
  }
  hostHtml = readFileSync(join(ROOT, "e2e/fixtures/item-host.html"), "utf8");
});

test.afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

// A test that ends while a sound plays leaves its audio stream open: stop the sounds.
test.afterEach(async ({ page }) => {
  for (const frame of page.frames()) {
    await frame
      .evaluate(() => {
        for (const audio of document.querySelectorAll("audio")) audio.pause();
      })
      .catch(() => undefined);
  }
});

/** Serves the host page and the deck from a fake https origin, and opens the deck at a slide. */
async function open(page: Page, look: Look, slide = 1): Promise<FrameLocator> {
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/host.html") {
      return route.fulfill({ contentType: "text/html", body: hostHtml });
    }
    if (path === "/item/index.html") {
      return route.fulfill({
        contentType: "text/html",
        body: pages.get(look) ?? "",
      });
    }
    return route.fulfill({ status: 404, body: "not here" });
  });
  await page.goto(`${ORIGIN}/host.html#${String(slide)}`);
  const frame = page.frameLocator("#item");
  await expect(
    frame.locator(`.slide[data-i="${String(slide)}"]`),
  ).toBeVisible();
  return frame;
}

const visible = (frame: FrameLocator) => frame.locator(".slide:not([hidden])");

/** A phone held upright, as deck.js and deck.css say it. */
function isUpright(page: Page): boolean {
  const size = page.viewportSize();
  return size !== null && size.width <= 600 && size.height > size.width;
}

/** The size of the page that this test runs at, for the name of a screenshot. */
const sizeName = (page: Page) => (isUpright(page) ? "phone" : "desktop");

/** The box of the visible slide and of the deck, and whether the slide is inside the deck. */
async function boxes(frame: FrameLocator) {
  const slide = await visible(frame).boundingBox();
  const deck = await frame.locator("#deck").boundingBox();
  expect(slide).not.toBeNull();
  expect(deck).not.toBeNull();
  if (slide === null || deck === null) throw new Error("no box");
  return {
    slide,
    deck,
    ratio: slide.width / slide.height,
    inside:
      slide.x >= deck.x - 1 &&
      slide.y >= deck.y - 1 &&
      slide.x + slide.width <= deck.x + deck.width + 1 &&
      slide.y + slide.height <= deck.y + deck.height + 1,
  };
}

/** A screenshot of the whole page, kept as a file of the test and attached to its report. */
async function shoot(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await info.attach(name, { path, contentType: "image/png" });
}

test.describe("a deck in the look of its topic, at the size of this project", () => {
  for (const look of LOOKS) {
    test(`a deck in a ${look} topic has the ${look} look`, async ({
      page,
    }, info) => {
      const upright = isUpright(page);
      const frame = await open(page, look, 2);
      await expect(frame.locator("html")).toHaveAttribute("data-look", look);
      await shoot(page, info, `look-${look}-${sizeName(page)}`);

      // The page: the layout of a phone held upright, or the page of the look, scaled and whole.
      const { ratio, inside, slide, deck } = await boxes(frame);
      if (upright) {
        await expect(frame.locator("#stage")).toHaveCSS("transform", "none");
        expect(slide.width).toBeGreaterThanOrEqual(
          (page.viewportSize()?.width ?? 0) - 1,
        );
      } else {
        await expect(frame.locator("#stage")).not.toHaveCSS(
          "transform",
          "none",
        );
        expect(ratio).toBeCloseTo(look === "phone" ? 400 / 720 : 960 / 540, 1);
        expect(inside, "the slide is whole inside the deck").toBe(true);
        expect(slide.height).toBeGreaterThan(deck.height * 0.9);
      }

      // The text: large in the phone look, and the size of a page in the desktop look.
      await frame.locator("#next").click();
      await frame.locator("#next").click();
      await expect(visible(frame)).toHaveAttribute("data-i", "4");
      await expect(visible(frame).locator(".pp-q__stem")).toHaveCSS(
        "font-size",
        look === "phone" ? "21px" : "17px",
      );
      if (look === "phone") {
        // A choice is a tap target of at least 44 px (on a page that is scaled, in page pixels).
        await expect(visible(frame).locator(".pp-choice").first()).toHaveCSS(
          "min-height",
          "44px",
        );
        if (upright) {
          const choice = await visible(frame)
            .locator(".pp-choice")
            .first()
            .boundingBox();
          expect(choice?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
      }
    });
  }
});
