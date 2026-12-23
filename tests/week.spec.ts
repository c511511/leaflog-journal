import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "block" });
test("weekly view analyzes only after a tap and clears the report when switching weeks", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { signedIn: true } }),
  );
  await page.route("**/api/week", (r) => {
    calls++;
    expect(r.request().postDataJSON().meals).toHaveLength(1);
    return r.fulfill({
      json: {
        patterns: ["Oats appear in the logged breakfast."],
        suggestions: ["Try adding berries to the oats."],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Manual entry" }).click();
  await page.getByLabel("Meal name").fill("Breakfast");
  await page.getByLabel("Food or product").fill("Oats");
  await page.getByText("Edit reference values").click();
  await page.getByLabel("Calories (kcal)", { exact: true }).fill("150");
  await page.getByRole("button", { name: "Confirm portions & save" }).click();
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(
    page.getByText("1 contributing day · 1 of 7 days logged"),
  ).toBeVisible();
  expect(calls).toBe(0);
  await page.getByRole("button", { name: "Analyze this week" }).click();
  await expect(page.getByText("Try adding berries to the oats.")).toBeVisible();
  expect(calls).toBe(1);
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.getByText("Try adding berries to the oats.")).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("button", { name: "Analyze this week" }),
  ).toBeDisabled();
});
