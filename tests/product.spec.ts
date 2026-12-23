import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "block" });
test("repair a saved food with no values using a selected database label", async ({
  page,
}) => {
  const product = {
    id: 1915258,
    name: "Pink Lady Apple Kombucha",
    brand: "Health-Ade",
    size: "16 fl oz",
    barcode: "851861006126",
  };
  await page.route("**/api/product", (r) =>
    r.fulfill({
      json:
        "query" in r.request().postDataJSON()
          ? { matches: [product] }
          : {
              label: {
                product,
                basis: "237 mL",
                grams: null,
                packageServings: 2,
                nutrients: { Calories: 40.3, Sugar: 3.01, Protein: 0 },
              },
            },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Manual entry" }).click();
  await page.getByLabel("Meal name").fill("Kombucha drink");
  await page.getByLabel("Food or product").fill("Kombucha");
  await page.getByRole("button", { name: "Confirm portions & save" }).click();
  await page
    .getByRole("button", { name: /Kombucha drink/ })
    .first()
    .click();
  await page.getByText("Find a published product label").click();
  await page.getByRole("button", { name: "Search USDA labels" }).click();
  await page.getByRole("button", { name: /Health-Ade.*851861006126/ }).click();
  await expect(page.getByText(/Published values applied/)).toBeVisible();
  await page.getByRole("button", { name: "Full package" }).click();
  await page.getByRole("button", { name: "Confirm portions & save" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Kombucha drink.*80.6 kcal/ }),
  ).toBeVisible();
});
