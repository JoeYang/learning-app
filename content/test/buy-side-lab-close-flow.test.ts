import { chromium, type Browser, type Locator } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { labFiles } from "../src/buy-side-desk/lab-page";
import { closeLab } from "../src/buy-side-desk/lab-tables";
import { CLOSE_LAB } from "../src/buy-side-desk-lab-close";
import { openLab } from "./lab-host";

/** Starting Chromium takes a moment. */
const TIMEOUT = 60_000;
const HTML = labFiles(CLOSE_LAB)["index.html"];
const PHONE = { width: 390, height: 600 };
const { steps } = CLOSE_LAB;
const keys = steps.map((s) => s.question.answer);
/** A choice that is not the right one. */
const miss = (i: number) => ((keys[i] ?? 0) + 1) % 4;

/** Where an element is in the frame's window, and how far the page is scrolled. */
const place = (locator: Locator) =>
  locator.evaluate((el) => {
    const box = (
      el as unknown as {
        getBoundingClientRect(): { top: number; bottom: number };
      }
    ).getBoundingClientRect();
    const scrolled = (globalThis as unknown as { scrollY: number }).scrollY;
    return { top: box.top, bottom: box.bottom, scrolled };
  });

const scrollWidth = (locator: Locator) =>
  locator.evaluate(
    (el) => (el as unknown as { scrollWidth: number }).scrollWidth,
  );

describe("the evening-close lab, under the app", { timeout: TIMEOUT }, () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
  });
  afterAll(async () => {
    await browser.close();
  });

  /** A lab opened on a phone and started at a step. */
  const open = async (at = 1, theme = "day", size = PHONE) => {
    const host = await openLab(browser, HTML, size);
    await host.start(at, theme);
    await expect.poll(host.progress).toHaveLength(1);
    const text = (id: string) => () => host.lab.locator(`#${id}`).textContent();
    const tap = (step: number, name: string) =>
      host.step(step).getByRole("button", { name, exact: true }).click();
    const off = (id: string) => () => host.lab.locator(`#${id}`).isDisabled();
    return { ...host, text, tap, off };
  };

  const cases = [600, 844].flatMap((height) =>
    (["day", "night"] as const).map((theme) => ({ height, theme })),
  );

  it.each(cases)(
    "locks, then opens each step within a 390×$height frame, $theme",
    async ({ height, theme }) => {
      // Right answers and wrong ones: a wrong one leaves two choices on the screen.
      for (const right of [true, false]) {
        const lab = await open(1, theme, { width: 390, height });
        const root = lab.lab.locator("html");
        expect(await root.getAttribute("data-theme")).toBe(
          theme === "night" ? "night" : "paper",
        );
        const next = lab.lab.locator("#next");
        for (const [i] of steps.entries()) {
          const n = i + 1;
          const step = lab.step(n);
          const controls = step.locator(".tool button");
          const count = await controls.count();
          expect(count).toBeGreaterThan(0);
          for (let k = 0; k < count; k++) {
            expect(await controls.nth(k).isDisabled()).toBe(true);
          }
          expect(await step.locator(".locked").isVisible()).toBe(true);
          expect(await next.isDisabled()).toBe(true);
          expect(await scrollWidth(root)).toBeLessThanOrEqual(390);

          const pick = right ? (keys[i] ?? 0) : miss(i);
          await lab.answer(n, pick);
          await expect.poll(() => next.isDisabled()).toBe(false);
          const choices = step.locator("[data-study-choice]");
          expect(await choices.nth(keys[i] ?? 0).getAttribute("class")).toBe(
            "choice right",
          );
          for (let k = 0; k < 4; k++) {
            expect(
              await choices.nth(k).isVisible(),
              `choice ${String(k)}`,
            ).toBe(k === pick || k === keys[i]);
          }
          expect(await controls.first().isEnabled()).toBe(true);
          const first = await place(controls.first());
          const bar = await place(lab.lab.locator("#bar"));
          expect(first.scrolled).toBe(0);
          expect(first.top).toBeGreaterThanOrEqual(0);
          expect(first.bottom).toBeLessThanOrEqual(bar.top);
          expect(bar.bottom).toBeLessThanOrEqual(height);
          expect(await scrollWidth(root)).toBeLessThanOrEqual(390);
          const buttons = lab.lab.locator("button:visible");
          for (let k = 0; k < (await buttons.count()); k++) {
            const box = await buttons.nth(k).boundingBox();
            expect(box?.height).toBeGreaterThanOrEqual(44);
          }
          if (n < steps.length) await lab.next();
        }
        await lab.page.close();
      }
    },
  );

  // One tap on each tool. A tool that fits is wholly in view; a taller one starts at the top.
  it("brings each tool into a 390×600 frame at a tap, or its top if it is taller", async () => {
    const lab = await open();
    const taps = ["0.25%", "Show the explain", "Compare", "Lower value"];
    for (const [i, name] of taps.entries()) {
      const n = i + 1;
      const tool = lab.step(n).locator(".tool");
      await lab.answer(n, miss(i));
      expect((await place(tool)).scrolled).toBe(0);
      await lab.tap(n, name);
      const bar = await place(lab.lab.locator("#bar"));
      const box = await place(tool);
      if (box.bottom - box.top <= bar.top) {
        expect.soft(box.top, `step ${String(n)}`).toBeGreaterThanOrEqual(0);
        expect
          .soft(box.bottom, `step ${String(n)}`)
          .toBeLessThanOrEqual(bar.top);
      } else {
        expect.soft(box.top, `step ${String(n)}`).toBeGreaterThanOrEqual(0);
        expect.soft(box.top, `step ${String(n)}`).toBeLessThanOrEqual(10);
      }
      if (n < taps.length) await lab.next();
    }
    await lab.page.close();
  });

  it("brings the folded choices back, and they send no second answer", async () => {
    const lab = await open();
    await lab.answer(1, 0);
    const other = lab.step(1).locator("[data-study-choice]").nth(2);
    await lab.tap(1, "Show all choices");
    await expect.poll(() => other.isVisible()).toBe(true);
    // Forced: the choice is disabled, and a tap on it must still say nothing.
    await other.click({ force: true });
    await lab.next();
    await lab.back();
    await other.click({ force: true });
    await lab.tap(1, "Hide the other choices");
    await expect.poll(() => other.isVisible()).toBe(false);
    // A later answer arrives after anything that the forced taps would have sent.
    await lab.next();
    await lab.answer(2, 1);
    await expect.poll(lab.answers).toHaveLength(2);
    expect((await lab.answers()).map((m) => [m.q, m.choice])).toEqual([
      [steps[0]?.question.id, 0],
      [steps[1]?.question.id, 1],
    ]);
    await lab.page.close();
  });

  it("shows what is left of the edge for each order", async () => {
    const lab = await open();
    await lab.answer(1, 0);
    const { orders, start } = closeLab.impact;
    expect(await lab.text("impact-left")()).toBe(orders[start]?.left);
    for (const o of orders) {
      await lab.tap(1, o.share);
      await expect.poll(lab.text("impact-cost")).toBe(o.impact);
      expect(await lab.text("impact-left")()).toBe(o.left);
    }
    await lab.page.close();
  });

  it("opens the total into its three lines, once", async () => {
    const lab = await open(2);
    await lab.answer(2, 0);
    const rows = lab.step(2).locator(".tool tbody tr:visible");
    expect(await rows.count()).toBe(1);
    expect(await rows.textContent()).toContain(closeLab.explain.total);
    await lab.tap(2, "Show the explain");
    await expect.poll(() => rows.count()).toBe(4);
    for (const [k, line] of closeLab.explain.lines.entries()) {
      expect(await lab.text(`explain-line-${String(k)}`)()).toBe(line.amount);
    }
    expect(await lab.text("explain-sum")()).toBe("They add up, to the dollar.");
    expect(await lab.off("explain-go")()).toBe(true);
    await lab.page.close();
  });

  it("compares, shows the cause of a crossed row, then repairs", async () => {
    const lab = await open(3);
    await lab.answer(3, 1);
    const { rows, repaired, rejected } = closeLab.reconcile;
    const marks = () =>
      Promise.all(rows.map((_, k) => lab.text(`rec-mark-${String(k)}`)()));
    const row = (k: number) => lab.lab.locator(`#rec-row-${String(k)}`);
    expect(await marks()).toEqual(["", "", "", ""]);
    expect(await lab.off("rec-repair")()).toBe(true);
    for (const k of [0, 1, 2, 3]) expect(await row(k).isDisabled()).toBe(true);
    await lab.tap(3, "Compare");
    await expect.poll(marks).toEqual(["✓", "✓", "✗", "✗"]);
    expect(await lab.off("rec-repair")()).toBe(true);
    for (const k of [0, 1, 2, 3]) {
      expect(await row(k).isDisabled()).toBe(rows[k]?.matches);
    }
    expect(await row(2).getAttribute("aria-label")).toBe(
      "DEF, does not match: show the cause",
    );
    expect(await row(0).getAttribute("aria-label")).toBe("ABC, matches");
    for (const k of [3, 2]) {
      await row(k).click();
      await expect.poll(lab.text("rec-cause")).toContain("wrong account code");
      expect(await lab.text("rec-cause")()).toContain(
        `${rejected.shares} × ${rejected.price} = ${rejected.cash}`,
      );
    }
    await lab.tap(3, "Repair");
    await expect.poll(lab.text("rec-state")).toBe("No break open");
    expect(await marks()).toEqual(["✓", "✓", "✓", "✓"]);
    for (const [k, r] of repaired.entries()) {
      expect(await lab.text(`rec-ledger-${String(k)}`)()).toBe(r.ledger);
      expect(await lab.text(`rec-broker-${String(k)}`)()).toBe(r.broker);
      expect(await row(k).isDisabled()).toBe(true);
    }
    expect(await lab.off("rec-repair")()).toBe(true);
    expect(await lab.off("rec-compare")()).toBe(true);
    await lab.page.close();
  });

  it("shows the cause of a break on the screen", async () => {
    const lab = await open(3);
    await lab.answer(3, 1);
    await lab.tap(3, "Compare");
    await lab.lab.locator("#rec-row-2").click();
    const cause = lab.lab.locator("#rec-cause");
    await expect.poll(() => cause.textContent()).not.toBe("");
    const box = await place(cause);
    const bar = await place(lab.lab.locator("#bar"));
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(bar.top);
    await lab.page.close();
  });

  it("has no table wider than four columns", async () => {
    const lab = await open();
    const widths = await lab.lab
      .locator("tr")
      .evaluateAll((rows) =>
        rows.map((row) =>
          Array.from(
            (row as unknown as { cells: ArrayLike<{ colSpan: number }> }).cells,
          ).reduce((sum, cell) => sum + cell.colSpan, 0),
        ),
      );
    expect(widths.length).toBeGreaterThan(0);
    expect(Math.max(...widths)).toBeLessThanOrEqual(4);
    await lab.page.close();
  });

  it("says what the mandate says, down to the last value and back", async () => {
    const lab = await open(4);
    await lab.answer(4, 3);
    const { nights } = closeLab.mandate;
    const shows = async (k: number) => {
      await expect.poll(lab.text("mandate-value")).toBe(nights[k]?.value);
      expect(await lab.text("mandate-fall")()).toBe(nights[k]?.fall);
      expect(await lab.text("mandate-action")()).toBe(nights[k]?.action);
    };
    await shows(0);
    expect(await lab.off("mandate-up")()).toBe(true);
    for (let k = 1; k < nights.length; k++) {
      await lab.tap(4, "Lower value");
      await shows(k);
      expect(await scrollWidth(lab.lab.locator("html"))).toBeLessThanOrEqual(
        390,
      );
    }
    expect(await lab.off("mandate-down")()).toBe(true);
    await lab.tap(4, "Higher value");
    await shows(nights.length - 2);
    await lab.page.close();
  });

  it("sends one answer a question, and study.done once, at the end", async () => {
    const lab = await open();
    for (const [i] of steps.entries()) {
      await lab.answer(i + 1, keys[i] ?? 0);
      expect(await lab.done()).toEqual([]);
      if (i === 1) {
        await lab.back();
        await lab.next();
      }
      if (i < steps.length - 1) await lab.next();
    }
    await lab.back();
    await lab.next();
    expect(await lab.done()).toEqual([]);
    await lab.next();
    await lab.next();
    await expect.poll(lab.done).toHaveLength(1);
    expect((await lab.answers()).map((m) => m.q)).toEqual(
      steps.map((s) => s.question.id),
    );
    await lab.page.close();
  });

  it("opens at step 3 locked, with the steps before as silent review", async () => {
    const lab = await open(3);
    expect(await lab.progress()).toEqual([3]);
    expect(await lab.off("rec-compare")()).toBe(true);
    expect(await lab.lab.locator("#next").isDisabled()).toBe(true);
    for (const n of [2, 1]) {
      await lab.back();
      await expect
        .poll(() => lab.step(n).locator(".review").isVisible())
        .toBe(true);
      expect(await lab.step(n).locator(".choice:visible").count()).toBe(1);
      expect(
        await lab.step(n).locator(".tool button").first().isEnabled(),
      ).toBe(true);
    }
    expect(await lab.answers()).toEqual([]);
    await lab.page.close();
  });

  it("opens the last step for a start past it", async () => {
    const lab = await open(99);
    expect(await lab.progress()).toEqual([steps.length]);
    expect(await lab.step(steps.length).isVisible()).toBe(true);
    await lab.page.close();
  });

  it("ignores a malformed start", async () => {
    const lab = await openLab(browser, HTML, PHONE);
    await lab.start(3, "day", { extra: true });
    await lab.start(0);
    await lab.start(3, "dusk");
    await lab.start(2);
    await expect.poll(lab.progress).toEqual([2]);
    await lab.page.close();
  });

  it("is finished by the click rule of the app's checker", async () => {
    const lab = await open();
    const first = (selector: string) =>
      lab.lab.locator(`${selector}:visible:enabled`).first();
    for (let k = 0; k < 2 * steps.length; k++) {
      const choice = first("[data-study-choice]");
      if ((await choice.count()) > 0) await choice.click();
      await first("[data-study-next]").click();
      if ((await lab.done()).length > 0) break;
    }
    await expect.poll(lab.done).toHaveLength(1);
    await lab.page.close();
  });
});
