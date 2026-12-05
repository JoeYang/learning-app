import { expect, test } from "@playwright/test";
import { mockApi } from "./support/api";
import { expectFeed } from "./support/drive";

test("the home screen renders", async ({ page, context }) => {
  await mockApi(context);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Joe's Learning App",
  );
  await expectFeed(page);
});

test("an unknown hash shows the home screen", async ({ page, context }) => {
  await mockApi(context);
  await page.goto("/#/nowhere");
  await expectFeed(page);
});

const DAY_PAPER = "rgb(253, 253, 251)";
const NIGHT_PAPER = "rgb(22, 22, 22)";

test.describe("the Night theme", () => {
  test("is Day by default, and one tap turns Night on and then off", async ({
    page,
  }) => {
    await page.goto("/");
    const night = page.getByRole("button", { name: "Night" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "day");
    await expect(night).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("body")).toHaveCSS("background-color", DAY_PAPER);

    await night.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    await expect(night).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      NIGHT_PAPER,
    );

    await night.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "day");
  });

  test("is saved: it survives a reload", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Night" }).click();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    await expect(page.getByRole("button", { name: "Night" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      await page.evaluate(() => window.localStorage.getItem("study.theme")),
    ).toBe("night");
  });

  test("follows a dark system by default", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      NIGHT_PAPER,
    );
  });

  test("lets a saved choice win over the system", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await page.getByRole("button", { name: "Night" }).click(); // dark system: this is Day
    await expect(page.locator("html")).toHaveAttribute("data-theme", "day");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "day");
  });

  test("is on the page before the first render", async ({ page, context }) => {
    await mockApi(context);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(() => {
      const seen: { atFirstRender: string | null } = { atFirstRender: "never" };
      Object.assign(window, { __seen: seen });
      const watch = new MutationObserver(() => {
        const root = document.getElementById("root");
        if (root !== null && root.childNodes.length > 0) {
          seen.atFirstRender =
            document.documentElement.getAttribute("data-theme");
          watch.disconnect();
        }
      });
      watch.observe(document, { childList: true, subtree: true });
    });
    await page.goto("/");
    await expectFeed(page);
    const seen = await page.evaluate(
      () =>
        (window as unknown as { __seen: { atFirstRender: string | null } })
          .__seen,
    );
    expect(seen.atFirstRender).toBe("night");
  });

  test("still switches when the browser will not give localStorage", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await page.getByRole("button", { name: "Night" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
    expect(errors).toEqual([]);
  });

  test("keeps the Night button at least 44 px high and wide", async ({
    page,
  }) => {
    await page.goto("/");
    const box = await page.getByRole("button", { name: "Night" }).boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(44);
  });
});

test("the viewport has the size of the project", async ({ page }, testInfo) => {
  await page.goto("/");
  const expected = testInfo.project.name.endsWith("-iphone")
    ? { width: 390, height: 844 }
    : { width: 1280, height: 720 };
  expect(page.viewportSize()).toEqual(expected);
  const inner = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  expect(inner).toEqual(expected);
});
