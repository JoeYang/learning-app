import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LAB } from "../src/financial-analysts-lab";
import { tables } from "../src/financial-analysts/lab-data";
import {
  AVERAGE_ORDER,
  CAFE_ORDERS,
  ORDERS,
  RATE,
  RIVAL,
  indexOf,
} from "../src/financial-analysts/lab-tables";
import { labFiles } from "../src/financial-analysts/lab-page";
import { openLab } from "./lab-host";

/** Starting Chromium takes a moment. */
const TIMEOUT = 60_000;
const HTML = labFiles()["index.html"];

describe("each step of the lab, under the app", { timeout: TIMEOUT }, () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
  });
  afterAll(async () => {
    await browser.close();
  });

  it("opens at step 1 with the question asked and the sliders disabled", async () => {
    const lab = await openLab(browser, HTML);
    await lab.start(1);
    await expect.poll(lab.progress).toEqual([1]);
    await expect
      .poll(() => lab.step(1).locator("h1").textContent())
      .toBe(LAB.steps[0].heading);
    await expect.poll(() => lab.step(2).isVisible()).toBe(false);
    await expect
      .poll(() => lab.lab.locator("#s1-orders").isDisabled())
      .toBe(true);
    await expect
      .poll(() => lab.lab.locator("[data-study-next]").isDisabled())
      .toBe(true);
    await expect
      .poll(() => lab.step(1).locator(".locked").isVisible())
      .toBe(true);
    await lab.page.close();
  });
  it("keeps every step's tools locked until its question is answered", async () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const lab = await openLab(browser, HTML);
      await lab.start(n);
      await expect.poll(lab.progress).toEqual([n]);
      const controls = lab.step(n).locator(".tool input, .tool button");
      const count = await controls.count();
      expect(count).toBeGreaterThan(0);
      for (let k = 0; k < count; k++) {
        expect(
          await controls.nth(k).isDisabled(),
          `step ${String(n)}, control ${String(k)}`,
        ).toBe(true);
      }
      await lab.page.close();
    }
  });

  it("sends one answer, shows why, opens the sliders and Next", async () => {
    const lab = await openLab(browser, HTML);
    await lab.start(1);
    await lab.answer(1, 2);
    await expect.poll(lab.answers).toEqual([
      expect.objectContaining({
        q: "fa-lab-orders",
        choice: 2,
        correct: true,
        firstTry: true,
      }),
    ]);
    await expect.poll(() => lab.step(1).locator(".why").isVisible()).toBe(true);
    await expect
      .poll(() => lab.lab.locator("#s1-orders").isDisabled())
      .toBe(false);
    await expect
      .poll(() => lab.lab.locator("[data-study-next]").isDisabled())
      .toBe(false);
    await expect
      .poll(() => lab.step(1).locator(".locked").isVisible())
      .toBe(false);
    await expect
      .poll(() =>
        lab.step(1).locator("[data-study-choice]").nth(0).isDisabled(),
      )
      .toBe(true);
    await lab.page.close();
  });
  it("marks a wrong answer, and shows the right one", async () => {
    const lab = await openLab(browser, HTML);
    await lab.start(1);
    await lab.answer(1, 0);
    await expect
      .poll(lab.answers)
      .toEqual([
        expect.objectContaining({ choice: 0, correct: false, firstTry: true }),
      ]);
    await expect
      .poll(() => lab.step(1).locator(".choice.right").textContent())
      .toBe(LAB.steps[0].question.options[2]);
    await lab.page.close();
  });
  it("shows the model's numbers as the sliders move, by mouse and by keyboard", async () => {
    const lab = await openLab(browser, HTML);
    await lab.start(1);
    await lab.answer(1, 2);
    await lab.setSlider("s1-orders", 387);
    const o = indexOf(ORDERS, 387);
    const a = indexOf(AVERAGE_ORDER, 6.8);
    await expect
      .poll(() => lab.lab.locator("#s1-profit").textContent())
      .toBe(tables.moves.profit[o]?.[a] ?? "");
    await expect
      .poll(() => lab.lab.locator("#s1-orders").getAttribute("aria-valuetext"))
      .toMatch(/387/);
    await lab.lab.locator("#s1-orders").focus();
    await lab.lab.locator("#s1-orders").press("ArrowRight");
    await expect
      .poll(() => lab.lab.locator("#s1-profit").textContent())
      .toBe(tables.moves.profit[o + 1]?.[a] ?? "");
    await lab.page.close();
  });
  it("switches the drivers in session 5's order, then fixes the planted mistake", async () => {
    const lab = await openLab(browser, HTML);
    await lab.start(2);
    await lab.answer(2, 1);
    for (const s of tables.switches.steps) {
      await lab.lab.locator("#s2-next").click();
      await expect
        .poll(() => lab.lab.locator("#s2-profit").textContent())
        .toBe(s.after);
    }
    await expect
      .poll(() => lab.lab.locator("#s2-next").isDisabled())
      .toBe(true);
    await lab.next();
    await lab.answer(3, 2);
    await expect
      .poll(() => lab.lab.locator("#s3-check").textContent())
      .toBe(tables.sheet.check.wrong);
    await lab.lab.locator("#s3-fix").click();
    await expect
      .poll(() => lab.lab.locator("#s3-check").textContent())
      .toBe(tables.sheet.check.right);
    await expect
      .poll(() => lab.lab.locator("#s3-profit").textContent())
      .toBe(tables.sheet.profit.right);
    await lab.page.close();
  });
  it("shows the rival and the café from the tables", async () => {
    const lab = await openLab(browser, HTML);
    await lab.start(4);
    await lab.answer(4, 2);
    await lab.setSlider("s4-near", 97);
    await expect
      .poll(() => lab.lab.locator("#s4-profit").textContent())
      .toBe(tables.rival.profit[indexOf(RIVAL, 97)] ?? "");
    await lab.next();
    await lab.answer(5, 2);
    await lab.setSlider("s5-rate", 0.12);
    await expect
      .poll(() => lab.lab.locator("#s5-npv").textContent())
      .toBe(
        tables.cafe.npv[indexOf(CAFE_ORDERS, 386)]?.[indexOf(RATE, 0.12)] ?? "",
      );
    await lab.page.close();
  });
});
