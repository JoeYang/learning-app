import { chromium, type Browser, type Locator } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { labFiles } from "../src/buy-side-desk/lab-page";
import { ticketLab } from "../src/buy-side-desk/lab-tables";
import { TICKET_LAB } from "../src/buy-side-desk-lab-ticket";
import { openLab } from "./lab-host";

/** Starting Chromium takes a moment. */
const TIMEOUT = 60_000;
const HTML = labFiles(TICKET_LAB)["index.html"];
const PHONE = { width: 390, height: 600 };
const { steps } = TICKET_LAB;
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

describe("the order-ticket lab, under the app", { timeout: TIMEOUT }, () => {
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

  // Every tool fits between the frame's top and the bar, so each must end up wholly there.
  it("brings the whole tool into a 390×600 frame at a tap, without a jump on the answer", async () => {
    const lab = await open();
    const taps = ["Calm 1.25% a day", "Larger", "Beta 1.5", "A$1m a day"];
    for (const [i, name] of taps.entries()) {
      const n = i + 1;
      const step = lab.step(n);
      await lab.answer(n, miss(i));
      expect((await place(step.locator(".tool"))).scrolled).toBe(0);
      await lab.tap(n, name);
      const bar = await place(lab.lab.locator("#bar"));
      const shown = step.locator(".tool, .tool output, .tool tbody tr");
      for (let k = 0; k < (await shown.count()); k++) {
        const box = await place(shown.nth(k));
        expect
          .soft(box.top, `step ${String(n)}, ${String(k)}`)
          .toBeGreaterThanOrEqual(0);
        expect
          .soft(box.bottom, `step ${String(n)}, ${String(k)}`)
          .toBeLessThanOrEqual(bar.top);
      }
      if (n < taps.length) await lab.next();
    }
    await lab.page.close();
  });

  it("leaves the page where it is when the tool is already in view", async () => {
    const lab = await open(1, "day", { width: 390, height: 844 });
    await lab.answer(1, miss(0));
    await lab.tap(1, "Calm 1.25% a day");
    expect((await place(lab.step(1).locator(".tool"))).scrolled).toBe(0);
    await lab.page.close();
  });

  it("sends no second answer for a step, with its choices shown again", async () => {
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

  it("brings the folded choices back, and folds them again", async () => {
    const lab = await open();
    await lab.answer(1, 0);
    const other = lab.step(1).locator("[data-study-choice]").nth(2);
    await lab.tap(1, "Show all choices");
    await expect.poll(() => other.isVisible()).toBe(true);
    await lab.tap(1, "Hide the other choices");
    await expect.poll(() => other.isVisible()).toBe(false);
    await lab.page.close();
  });

  it("shows the size of each stock", async () => {
    const lab = await open();
    await lab.answer(1, 0);
    const { stocks, start } = ticketLab.size;
    expect(await lab.text("size-position")()).toBe(stocks[start]?.position);
    for (const s of stocks) {
      await lab.tap(1, `${s.label} ${s.volatility} a day`);
      await expect.poll(lab.text("size-position")).toBe(s.position);
      await expect.poll(lab.text("size-move")).toBe(s.move);
    }
    await lab.page.close();
  });

  it("checks each order against the mandate, to both ends of the stepper", async () => {
    const lab = await open(2);
    await lab.answer(2, 1);
    const { sizes, tickets, startSize } = ticketLab.check;
    const shows = async (side: number, size: number) => {
      const ticket = tickets[side]?.[size];
      await expect.poll(lab.text("check-size")).toBe(sizes[size]);
      await expect.poll(lab.text("check-result")).toBe(ticket?.result);
      for (const [k, row] of (ticket?.rows ?? []).entries()) {
        expect(await lab.text(`check-now-${String(k)}`)()).toBe(row.now);
        expect(await lab.text(`check-after-${String(k)}`)()).toBe(row.after);
        expect(await lab.text(`check-limit-${String(k)}`)()).toBe(row.limit);
        expect(
          await lab.lab.locator(`#check-row-${String(k)}.over`).count(),
        ).toBe(row.over ? 1 : 0);
      }
    };
    await shows(1, startSize);
    await lab.tap(2, "Larger");
    await lab.tap(2, "Larger");
    await shows(1, 3);
    expect(await lab.text("check-result")()).toBe("Block: position");
    await lab.tap(2, "Buy");
    await shows(0, 3);
    await lab.tap(2, "Larger");
    await shows(0, 4);
    expect(await lab.text("check-result")()).toBe("Pass");
    await lab.tap(2, "Larger");
    await shows(0, 5);
    expect(await lab.text("check-result")()).toBe("Block: position");
    for (let k = 6; k <= 7; k++) await lab.tap(2, "Larger");
    await shows(0, sizes.length - 1);
    expect(await lab.off("check-up")()).toBe(true);
    for (let k = 1; k < sizes.length; k++) await lab.tap(2, "Smaller");
    await shows(0, 0);
    expect(await lab.off("check-down")()).toBe(true);
    await lab.page.close();
  });

  it("hedges each beta, and takes the hedge off when the beta changes", async () => {
    const lab = await open(3);
    await lab.answer(3, 2);
    const { betas, start } = ticketLab.hedge;
    expect(await lab.text("hedge-after")()).toBe(betas[start]?.netAfter);
    for (const b of betas) {
      await lab.tap(3, `Beta ${b.beta}`);
      await expect.poll(lab.text("hedge-after")).toBe(b.netAfter);
      expect(await lab.text("hedge-futures")()).toBe("None");
      expect(await lab.text("hedge-left")()).toBe(b.netAfter);
      await lab.tap(3, "Hedge with futures");
      await expect.poll(lab.text("hedge-futures")).toBe(b.futures);
      expect(await lab.text("hedge-left")()).toBe(b.netLeft);
      expect(await lab.off("hedge-go")()).toBe(true);
    }
    await lab.page.close();
  });

  it("sends an order only where the ticket passes it", async () => {
    const lab = await open(4);
    await lab.answer(4, 1);
    for (const v of ticketLab.exit.volumes) {
      await lab.tap(4, `${v.volume} a day`);
      await expect.poll(lab.text("exit-days")).toBe(v.days);
      expect(await lab.text("exit-result")()).toBe(v.result);
      expect(await lab.text("exit-sent")()).toBe("");
      expect(await lab.off("exit-send")()).toBe(v.blocked);
      if (!v.blocked) {
        await lab.tap(4, "Send");
        await expect
          .poll(lab.text("exit-sent"))
          .toBe("Sent to the paper broker.");
        expect(await lab.off("exit-send")()).toBe(true);
      }
    }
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
    expect(await lab.off("hedge-go")()).toBe(true);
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
