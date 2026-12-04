import { expect, test } from "@playwright/test";

test("the home screen renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Joe's Learning App",
  );
  await expect(page.getByText("No session in progress")).toBeVisible();
});

test("an unknown hash shows the home screen", async ({ page }) => {
  await page.goto("/#/nowhere");
  await expect(page.getByText("No session in progress")).toBeVisible();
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
