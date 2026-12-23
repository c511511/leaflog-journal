import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { blank, portions, sum, mealSchema } from "../lib/food";
import { readMeals, saveMeal, deleteMeal } from "../lib/storage";
import { analyze, evidence } from "../lib/analysis";
import { authorized, bytes, sameSite, token } from "../lib/security";
import type { GenerateContentResponse } from "@google/genai";
test("package, fraction, grams, missing values and zero", () => {
  const item = {
    ...blank(),
    grams: 25,
    packageServings: 4,
    portion: 2,
    nutrients: { Calories: 100, Sodium: 0 },
  };
  assert.equal(portions(0.5, "package", item), 2);
  assert.equal(portions(1, "package", item), 4);
  assert.equal(portions(37.5, "grams", item), 1.5);
  assert.deepEqual(sum([item, blank()], "Calories"), {
    value: 200,
    partial: true,
  });
  assert.equal(sum([item], "Sugar").value, null);
  assert.equal(sum([item], "Sodium").value, 0);
});
test("IndexedDB persists updates and deletes", async () => {
  const meal = mealSchema.parse({
    id: crypto.randomUUID(),
    date: "2026-01-01",
    time: "12:20",
    name: "Lunch",
    items: [blank()],
  });
  await saveMeal(meal);
  await saveMeal({ ...meal, name: "Edited" });
  assert.equal((await readMeals())[0].name, "Edited");
  await deleteMeal(meal.id);
  assert.equal((await readMeals()).length, 0);
});
const fake = (obj: unknown) => obj as GenerateContentResponse;
const vision = fake({
  text: JSON.stringify({
    foods: [
      {
        name: "Test oats",
        basis: "40 g",
        grams: 40,
        packageServings: 10,
        packageSize: "400 g",
        portion: 1.5,
        visibleLabel: true,
        nutrients: [{ key: "Calories", value: 150 }],
      },
    ],
  }),
});
const grounded = fake({
  candidates: [
    {
      groundingMetadata: {
        webSearchQueries: ["test oats"],
        groundingChunks: [
          {
            web: { title: "Fixture label", uri: "https://example.org/fixture" },
          },
        ],
        groundingSupports: [
          {
            segment: { text: "Test oats per 40 g. Calories: 150 kcal." },
            groundingChunkIndices: [0],
          },
        ],
      },
    },
  ],
});
test("recognition, active search and source attribution via SDK fixtures", async () => {
  const results = [
    vision,
    grounded,
    fake({
      text: JSON.stringify({
        rows: [
          {
            food: 0,
            basis: "40 g",
            grams: 40,
            packageServings: 10,
            nutrients: [
              { key: "Calories", value: 150, evidence: 0 },
              { key: "Fat", value: 7, evidence: 0 },
            ],
          },
        ],
      }),
    }),
  ];
  let stage = 0;
  const { items } = await analyze(
    Buffer.from("fixture"),
    async (p) => {
      if (stage === 1)
        assert.deepEqual(p.config?.tools, [{ googleSearch: {} }]);
      return results[stage++];
    },
    true,
  );
  assert.equal(items[0].origin, "Published reference");
  assert.equal(items[0].sources[0].url, "https://example.org/fixture");
  assert.equal(items[0].nutrients.Fat, undefined);
  assert.equal(sum(items, "Calories").value, 225);
});
test("search failure keeps label explicitly unverified", async () => {
  let count = 0;
  const { items } = await analyze(
    Buffer.alloc(1),
    async () => {
      if (count++) throw Error("quota");
      return vision;
    },
    true,
  );
  assert.equal(items[0].origin, "Visible label · unverified");
  assert.deepEqual(items[0].sources, []);
  assert.deepEqual(evidence(fake({})), []);
});
test("non-food identification rejected", async () => {
  await assert.rejects(
    analyze(Buffer.alloc(1), async () => fake({ text: '{"foods":[]}' }), true),
    /No identifiable food/,
  );
});
test("session, origin and bounded body checks", async () => {
  process.env.SESSION_SECRET = "x".repeat(48);
  const signed = await token();
  assert.equal(
    await authorized(
      new Request("https://example.org", {
        headers: { cookie: "leaflog=" + signed },
      }),
    ),
    true,
  );
  assert.equal(await authorized(new Request("https://example.org")), false);
  assert.throws(() =>
    sameSite(
      new Request("https://example.org", {
        headers: { origin: "https://example.com" },
      }),
    ),
  );
  await assert.rejects(
    bytes(
      new Request("https://example.org", {
        method: "POST",
        body: "large payload",
      }),
      3,
    ),
    /limit/,
  );
});
