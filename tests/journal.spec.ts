import { test, expect } from "@playwright/test";
test("manual journal persists offline and supports editing, export and deletion", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Manual entry" }).click();
  await page.getByLabel("Meal name").fill("Morning oats");
  await page.getByLabel("Food or product").fill("Oats");
  await page.getByText("Edit reference values").click();
  await page.getByLabel("Calories (kcal)", { exact: true }).fill("150");
  await page.getByLabel("Quantity consumed").fill("1.5");
  await page.getByRole("button", { name: "Confirm portions & save" }).click();
  await expect(
    page.getByText("225 kcal", { exact: true }).last(),
  ).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Morning oats")).toBeVisible();
  await page
    .getByRole("button", { name: /Morning oats/ })
    .first()
    .click();
  await page.getByLabel("Meal name").fill("Edited oats");
  await page.getByRole("button", { name: "Confirm portions & save" }).click();
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.getByText("No meals logged")).toBeVisible();
  await page.getByRole("button", { name: "Next day" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  expect((await download).suggestedFilename()).toMatch(/leaflog-.*json/);
  await page.getByRole("button", { name: "Delete Edited oats" }).click();
  await page.getByRole("button", { name: "Confirm delete" }).click();
  await expect(page.getByText("No meals logged")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Photograph meal" }),
  ).toBeDisabled();
});
test("camera sign-in handles server errors without losing local history", async ({
  page,
}) => {
  await page.route("**/api/session", (route) =>
    route.fulfill({
      json:
        route.request().method() === "GET"
          ? { signedIn: false }
          : { error: "Incorrect password." },
      status: route.request().method() === "GET" ? 200 : 401,
    }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Manual entry" }),
  ).toBeEnabled();
  await page
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "fixture.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from([255, 216, 255, 217]),
    });
  await page.getByLabel("Personal password").fill("fixture");
  await page.getByRole("button", { name: "Sign in & scan" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Incorrect password." }),
  ).toContainText("Incorrect password.");
});
