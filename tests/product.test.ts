import test from "node:test";
import assert from "node:assert/strict";
import type { GenerateContentResponse } from "@google/genai";
import { analyze } from "../lib/analysis";
import { exactProduct, parseLabel } from "../lib/usda";
import { supportsValue } from "../lib/citation";
import { sum } from "../lib/food";
const raw = {
  fdcId: 1915258,
  description: "KOMBUCHA BUBBLY PROBIOTIC TEA, PINK LADY APPLE",
  brandName: "HEALTH-ADE",
  gtinUpc: "851861006126",
  packageWeight: "16 fl oz/473 mL/1 PT",
  servingSize: 237,
  servingSizeUnit: "ml",
  labelNutrients: {
    calories: { value: 40.3 },
    sugars: { value: 3.01 },
    protein: { value: 0 },
  },
};
const label = parseLabel(raw),
  p = label.product;
const identity = {
  brand: "Health-Ade",
  product: "Pink Lady Apple Kombucha",
  barcode: "",
};
test("a front-only kombucha scan gets per-serving USDA values even when grounding fails", async () => {
  const vision = {
    text: JSON.stringify({
      foods: [
        {
          identity,
          name: "Health-Ade Pink Lady Apple Kombucha",
          packageSize: "473 mL",
          basis: "1 bottle",
          grams: null,
          packageServings: null,
          portion: 1,
          visibleLabel: false,
          nutrients: [],
        },
      ],
    }),
  } as GenerateContentResponse;
  let calls = 0;
  const { items } = await analyze(
    Buffer.from("fixture"),
    async () => {
      if (calls++) throw Error("research unavailable");
      return vision;
    },
    true,
    { search: async () => [p], label: async () => label },
  );
  assert.equal(items[0].basis, "237 mL");
  assert.equal(items[0].grams, null);
  assert.equal(items[0].nutrients.Protein, 0);
  assert.equal(items[0].nutrients.Sodium, undefined);
  assert.equal(items[0].nutrients.Sugar, 3.01);
  assert.equal(sum(items, "Calories").value, 40.3);
  assert.match(items[0].sources[0].url, /1915258/);
});
test("ambiguous size, wrong flavor, and a similarly named formulation require confirmation", () => {
  assert.equal(exactProduct([p], identity, "48 fl oz"), undefined);
  assert.equal(
    exactProduct([p], { ...identity, product: "Ginger Kombucha" }, "473 ml"),
    undefined,
  );
  assert.equal(
    exactProduct([{ ...p, name: p.name + " ZERO SUGAR" }], identity, "473 ml"),
    undefined,
  );
  assert.equal(
    exactProduct(
      [p, { ...p, id: 2, barcode: "555555555555" }],
      identity,
      "473 ml",
    ),
    undefined,
  );
  assert.equal(
    exactProduct([p], { ...identity, barcode: "0851861006126" }, ""),
    p,
  );
});
test("citations accept prose and label formatting and reject unrelated numbers", () => {
  assert.ok(
    supportsValue(
      "Per bottle: 40 calories, 3 g of total sugars.",
      "Calories",
      40,
    ),
  );
  assert.ok(
    supportsValue("Per bottle: 40 calories, 3 g of total sugars.", "Sugar", 3),
  );
  assert.ok(supportsValue("Total Carbohydrate: 9 grams", "Carbohydrates", 9));
  assert.equal(supportsValue("Protein: 0 g. Sugar: 3 g.", "Protein", 3), false);
  assert.equal(supportsValue("Added sugars: 3 g", "Sugar", 3), false);
});
