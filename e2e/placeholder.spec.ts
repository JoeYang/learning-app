import { expect, test } from "@playwright/test";

test("the placeholder page loads and its TypeScript module runs", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Joe's Learning App",
  );
  await expect(page.locator("#status")).toHaveText("TypeScript is running.");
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
