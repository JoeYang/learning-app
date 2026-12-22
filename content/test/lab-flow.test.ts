import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LAB } from "../src/financial-analysts-lab";
import { readFileSync } from "node:fs";
import { manifestSchema } from "@joes-learning-app/schema";
import { labFiles } from "../src/financial-analysts/lab-page";
import { inView, openLab } from "./lab-host";

const FOLDER = new URL(`../${LAB.id}/`, import.meta.url);

describe("the lab's files", () => {
  const files = labFiles();

  it("are the files in the content folder: the page is not older than its source", () => {
    expect(readFileSync(new URL("index.html", FOLDER), "utf8")).toBe(
      files["index.html"],
    );
    expect(readFileSync(new URL("manifest.json", FOLDER), "utf8")).toBe(
      files["manifest.json"],
    );
  });

  it("have a manifest the app accepts, with each question pointing at its step", () => {
    const manifest = manifestSchema.parse(JSON.parse(files["manifest.json"]));
    expect(manifest.kind).toBe("html");
    expect(manifest.questions?.map((q) => [q.id, q.slide])).toEqual(
      LAB.steps.map((s, i) => [s.question.id, i + 1]),
    );
  });
});

/** Starting Chromium takes a moment. */
const TIMEOUT = 60_000;
const HTML = labFiles()["index.html"];

describe(
  "the lab from start to end, under the app",
  { timeout: TIMEOUT },
  () => {
    let browser: Browser;
    beforeAll(async () => {
      browser = await chromium.launch({ headless: true });
    });
    afterAll(async () => {
      await browser.close();
    });

    it("goes through all six steps, and calls study.done only at the end", async () => {
      const lab = await openLab(browser, HTML);
      await lab.start(1);
      for (const [i, s] of LAB.steps.entries()) {
        await lab.answer(i + 1, s.question.answer);
        if (i < LAB.steps.length - 1) {
          expect(await lab.done()).toEqual([]);
          await lab.next();
        }
      }
      await expect
        .poll(() => lab.lab.locator("[data-study-next]").textContent())
        .toBe("Finish the lab");
      await lab.next();
      await lab.next();
      await expect.poll(lab.done).toHaveLength(1);
      expect(await lab.progress()).toEqual([1, 2, 3, 4, 5, 6]);
      expect((await lab.answers()).map((m) => m.correct)).toEqual(
        LAB.steps.map(() => true),
      );
      await lab.page.close();
    });
    it("resumes at step 4: the steps before are review and send nothing", async () => {
      const lab = await openLab(browser, HTML);
      await lab.start(4);
      await expect.poll(lab.progress).toEqual([4]);
      await expect
        .poll(() => lab.lab.locator("#s4-near").isDisabled())
        .toBe(true);
      await lab.back();
      await expect
        .poll(() => lab.step(3).locator(".review").isVisible())
        .toBe(true);
      await expect
        .poll(() =>
          lab.step(3).locator("[data-study-choice]").nth(0).isDisabled(),
        )
        .toBe(true);
      await expect
        .poll(() => lab.lab.locator("[data-study-next]").isDisabled())
        .toBe(false);
      expect(await lab.answers()).toEqual([]);
      await lab.page.close();
    });
    it("opens the last step for a start past it, and ignores a malformed start", async () => {
      const lab = await openLab(browser, HTML);
      await lab.start(1, "day", { extra: true });
      await lab.start(99);
      await expect.poll(lab.progress).toEqual([6]);
      await expect.poll(() => lab.step(6).isVisible()).toBe(true);
      await lab.page.close();
    });
    it("wears the night theme when the app asks for it", async () => {
      const lab = await openLab(browser, HTML);
      await lab.start(1, "night");
      await expect
        .poll(() => lab.lab.locator("html").getAttribute("data-theme"))
        .toBe("night");
      await lab.page.close();
    });
    it("fits a phone-sized frame, with Next in view, on every step", async () => {
      const lab = await openLab(browser, HTML, { width: 390, height: 600 });
      await lab.start(1);
      for (const [i, s] of LAB.steps.entries()) {
        await lab.answer(i + 1, s.question.answer);
        const wide = await lab.lab
          .locator("html")
          .evaluate(
            (el) =>
              (el as unknown as { scrollWidth: number; clientWidth: number })
                .scrollWidth >
              (el as unknown as { clientWidth: number }).clientWidth,
          );
        expect(wide).toBe(false);
        await expect
          .poll(() => inView(lab.lab.locator("[data-study-next]")))
          .toBe(true);
        if (i < LAB.steps.length - 1) await lab.next();
      }
      await lab.page.close();
    });
  },
);
