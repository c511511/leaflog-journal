import test from "node:test";
import assert from "node:assert/strict";
import { blank, type Meal } from "../lib/food";
import {
  weeklyReport,
  weekDays,
  analysisInput,
  weeklyInput,
} from "../lib/week";
test("Monday week boundaries cross years and ignore adjacent weeks", () => {
  assert.deepEqual(
    weekDays("2027-01-03").filter((_, i) => i === 0 || i === 6),
    ["2026-12-28", "2027-01-03"],
  );
  assert.equal(weekDays("2027-01-04")[0], "2027-01-04");
});
test("weekly averages use nutrient-specific complete logged days and retain zero", () => {
  function meal(date: string, cal: number, sodium?: number): Meal {
    return {
      date,
      id: crypto.randomUUID(),
      name: "Lunch",
      time: "12:00",
      items: [
        {
          ...blank(),
          portion: 2,
          nutrients: { Calories: cal, Sodium: sodium },
        },
      ],
    };
  }
  const report = weeklyReport("2027-01-01", [
    meal("2027-01-01", 50, 0),
    meal("2027-01-02", 150, 10),
    meal("2027-01-02", 100),
    meal("2027-01-04", 1000),
  ]);
  assert.equal(report.logged, 2);
  assert.equal(report.averages.find((a) => a.key === "Calories")?.value, 300);
  assert.deepEqual(
    report.averages.find((a) => a.key === "Sodium"),
    { key: "Sodium", unit: "mg", value: 0, days: 1 },
  );
  assert.equal(report.averages.find((a) => a.key === "Iron")?.value, null);
  const input = analysisInput(report);
  assert.equal(input.meals.length, 3);
  assert.ok(weeklyInput.safeParse(input).success);
  assert.ok(!weeklyInput.safeParse({ ...input, start: "2026-12-21" }).success);
});
