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
// sample deck is built three times by the build-item command, with --silent, so that no site and
// no passcode are needed: into a folder with a phone topic that lists it, into one with a desktop
// topic that lists it, and into one with no topic. The test imports no code of the kits.

const ORIGIN = "https://study.test";
const ROOT = resolve(import.meta.dirname, "..");
const ID = "observer-deck";

type Look = "phone" | "desktop";
const LOOKS: Look[] = ["phone", "desktop"];

/** The page of each build, by the look of its topic. `none`: a deck that no topic lists. */
const pages = new Map<Look | "none", string>();
let folder: string;
let hostHtml: string;
let slideCount: number;

test.beforeAll(() => {
  test.setTimeout(240_000);
  folder = mkdtempSync(join(tmpdir(), "deck-looks-e2e-"));
  for (const look of [...LOOKS, "none"] as const) {
    const content = join(folder, look, "content");
    mkdirSync(join(content, "topics"), { recursive: true });
    if (look !== "none") {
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
    }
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
  slideCount =
    (pages.get("none") ?? "").split('<section class="slide ').length - 1;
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
async function open(
  page: Page,
  look: Look | "none",
  slide = 1,
): Promise<FrameLocator> {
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

/**
 * Shows every slide with its Solution, and says how far the slide is from fitting. On a page of
 * fixed size the body and the slide must hold everything. On a phone held upright the slide
 * grows and the deck scrolls, so only the width has to fit. `each` looks at a slide once it is
 * shown whole.
 */
async function everySlideFits(
  frame: FrameLocator,
  upright: boolean,
  each: (n: number) => Promise<void> = () => Promise.resolve(),
) {
  for (let n = 1; n <= slideCount; n += 1) {
    const slide = visible(frame);
    await expect(slide).toHaveAttribute("data-i", String(n));
    const question = slide.locator(".pp-q");
    if ((await question.count()) > 0) {
      const key = await question.getAttribute("data-answer");
      await slide.locator(`.pp-choice[data-index="${String(key)}"]`).click();
      await expect(slide.locator(".pp-env--solution")).toBeVisible();
    }
    const fits = await slide.evaluate((s: HTMLElement) => {
      const body = s.querySelector<HTMLElement>(".slide__body");
      const deck = document.getElementById("deck");
      return {
        bodyWide: (body?.scrollWidth ?? 0) - (body?.clientWidth ?? 0),
        bodyTall: (body?.scrollHeight ?? 0) - (body?.clientHeight ?? 0),
        slideTall: s.scrollHeight - s.clientHeight,
        deckWide: (deck?.scrollWidth ?? 0) - (deck?.clientWidth ?? 0),
      };
    });
    const where = `slide ${String(n)}`;
    expect(fits.bodyWide, `${where} is too wide`).toBeLessThanOrEqual(1);
    expect(fits.deckWide, `${where} scrolls sideways`).toBeLessThanOrEqual(1);
    if (!upright) {
      expect(fits.bodyTall, `${where} is too tall`).toBeLessThanOrEqual(1);
      expect(fits.slideTall, `${where} overflows`).toBeLessThanOrEqual(1);
    }
    await each(n);
    if (n < slideCount) await frame.locator("#next").click();
  }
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
        // The whole width of the screen, and no more.
        const width = page.viewportSize()?.width ?? 0;
        expect(slide.width).toBeGreaterThanOrEqual(width - 1);
        expect(slide.width).toBeLessThanOrEqual(width + 0.5);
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

    test(`with every Solution shown, no slide of a ${look} deck overflows its page`, async ({
      page,
    }) => {
      const frame = await open(page, look);
      await everySlideFits(frame, isUpright(page));
    });
  }

  test("a deck that no topic lists has no look, and the page of 800 by 500 it always had", async ({
    page,
  }) => {
    const frame = await open(page, "none");
    await expect(frame.locator("html")).not.toHaveAttribute("data-look", /.*/);
    await expect(frame.locator("html")).toHaveAttribute("data-theme", "paper");
    await everySlideFits(frame, isUpright(page), async (n) => {
      if (n !== 2) return;
      if (isUpright(page)) {
        await expect(frame.locator("#stage")).toHaveCSS("transform", "none");
        await expect(visible(frame).locator(".pp-env__body")).toHaveCSS(
          "font-size",
          "17px",
        );
      } else {
        expect((await boxes(frame)).ratio).toBeCloseTo(800 / 500, 1);
      }
    });
  });
});

test.describe("a deck on a phone held upright", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("a deck in a desktop topic still reads: the slide is whole, with no overflow", async ({
    page,
  }) => {
    const frame = await open(page, "desktop");
    await expect(frame.locator("html")).toHaveAttribute("data-look", "desktop");
    await everySlideFits(frame, true, async (n) => {
      const slide = visible(frame);
      // Whole: laid out at the width of the screen, not a page scaled down and not one cut off.
      await expect(frame.locator("#stage")).toHaveCSS("transform", "none");
      const box = await slide.boundingBox();
      expect(box?.x ?? -1, `slide ${String(n)}`).toBeGreaterThanOrEqual(0);
      expect(box?.width ?? 0, `slide ${String(n)}`).toBeGreaterThanOrEqual(389);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390.5);
      // Reads: the text is the size of a page of Preprint, 17 px, and not scaled.
      await expect(slide.locator(".slide__body")).toHaveCSS(
        "font-size",
        "17px",
      );
    });
  });
});

test.describe("printed", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "page.pdf is made by Chromium only",
  );

  for (const look of [...LOOKS, "none"] as const) {
    test(`a deck ${look === "none" ? "that no topic lists" : `in a ${look} topic`} is one page for each slide, of the size of its page`, async ({
      page,
    }) => {
      await page.route(`${ORIGIN}/**`, (route) =>
        route.fulfill({
          contentType: "text/html",
          body: pages.get(look) ?? "",
        }),
      );
      await page.goto(`${ORIGIN}/deck.html`);
      const pdf = (
        await page.pdf({ preferCSSPageSize: true, printBackground: true })
      ).toString("latin1");
      const count = (pdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
      expect(count).toBe(slideCount);
      const media = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(
        pdf,
      );
      // A CSS pixel is 0.75 of a point.
      const [width, height] =
        look === "phone"
          ? [400, 720]
          : look === "desktop"
            ? [960, 540]
            : [800, 500];
      expect(Number(media?.[1])).toBeCloseTo(width * 0.75, 0);
      expect(Number(media?.[2])).toBeCloseTo(height * 0.75, 0);
    });
  }
});

// A browser that ignores the size in `@page` prints on its own paper, such as Letter, 816 px wide.
// The page of a look is then laid out at its own size, and must still start inside the paper.
test.describe("printed on paper that is wider than the page of the look", () => {
  for (const look of [...LOOKS, "none"] as const) {
    test(`a deck ${look === "none" ? "that no topic lists" : `in a ${look} topic`} starts inside the paper`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 816, height: 1056 });
      await page.emulateMedia({ media: "print" });
      await page.route(`${ORIGIN}/**`, (route) =>
        route.fulfill({
          contentType: "text/html",
          body: pages.get(look) ?? "",
        }),
      );
      await page.goto(`${ORIGIN}/deck.html`);
      const box = await page.locator(".slide").first().boundingBox();
      expect(box).not.toBeNull();
      expect(
        box?.x ?? -1,
        "the slide starts at the left of the paper",
      ).toBeGreaterThanOrEqual(0);
      expect(
        box?.y ?? -1,
        "the slide starts at the top of the paper",
      ).toBeGreaterThanOrEqual(0);
    });
  }
});
