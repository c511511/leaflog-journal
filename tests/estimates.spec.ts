import { expect, test } from "@playwright/test";
import { blank } from "../lib/food";
test.use({ serviceWorkers: "block" });
test("a photographed vegetable portion opens in grams and corrected macros persist", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { signedIn: true } }),
  );
  await page.route("**/api/scan", (r) =>
    r.fulfill({
      json: {
        items: [
          {
            ...blank(),
            name: "Broccoli",
            basis: "100 g",
            grams: 100,
            portion: 2.4,
            photoPortion: "About 240 g pictured · one small head",
            origin: "Unverified estimate",
            nutrients: {
              Calories: 34,
              Protein: 2.8,
              Carbohydrates: 6.6,
              Fat: 0.4,
            },
          },
        ],
      },
    }),
  );
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page
    .locator("input[type=file]")
    .last()
    .setInputFiles("public/icon-180.png");
  await expect(page.getByLabel("Quantity consumed")).toHaveValue("240");
  await page.getByLabel("Quantity consumed").fill("150");
  await expect(page.getByText(/Meal total · 51 kcal/)).toBeVisible();
  await expect(
    page.getByText("Protein 4.2 g · Carbohydrates 9.9 g · Fat 0.6 g"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm portions & save" }).click();
  await expect(
    page.getByRole("button", { name: /Broccoli.*51 kcal/ }).first(),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: /Broccoli.*51 kcal/ })
    .first()
    .click();
  await expect(page.getByLabel("Quantity consumed")).toHaveValue("150");
});
