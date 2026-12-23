import test from "node:test";
import assert from "node:assert/strict";
import type { GenerateContentResponse } from "@google/genai";
import { analyze } from "../lib/analysis";
import { sum } from "../lib/food";
const carrot = {
  name: "Carrots",
  identity: null,
  packageSize: "",
  packageServings: null,
  basis: "100 g",
  grams: 100,
  portion: 1,
  picturedGrams: 180,
  portionCue: "Three medium carrots",
  visibleLabel: false,
  nutrients: [
    { key: "Calories", value: 41 },
    { key: "Protein", value: 0.9 },
    { key: "Carbohydrates", value: 9.6 },
    { key: "Fat", value: 0.2 },
  ],
};
const mock = (v: unknown) =>
  ({ text: JSON.stringify(v) }) as GenerateContentResponse;
test("ingredient estimates keep the photographed mass, with totals recalculated after review", async () => {
  let calls = 0;
  const result = await analyze(
    Buffer.alloc(1),
    async () => {
      if (calls++) throw Error("Search unavailable");
      return mock({
        foods: [
          carrot,
          { ...carrot, name: "Cooked broccoli", picturedGrams: 90 },
        ],
      });
    },
    true,
  );
  assert.equal(calls, 2);
  assert.equal(result.items[0].portion, 1.8);
  assert.equal(result.items[1].portion, 0.9);
  assert.match(result.items[0].photoPortion!, /180 g/);
  assert.equal(result.items[0].origin, "Unverified estimate");
  assert.equal(sum([result.items[0]], "Calories").value, 73.8);
  result.items[0].portion = 0.5;
  assert.equal(sum([result.items[0]], "Calories").value, 20.5);
});
test("failed online lookup triggers one batch estimate for missing macros without replacing known values", async () => {
  const stages: string[] = [];
  const result = await analyze(
    Buffer.alloc(1),
    async (p) => {
      if (p.config?.tools) {
        stages.push("search");
        throw Error("no match");
      }
      if (!stages.length) {
        stages.push("vision");
        return mock({
          foods: [{ ...carrot, nutrients: [{ key: "Fat", value: 0 }] }],
        });
      }
      stages.push("estimate");
      return mock({
        rows: [{ i: 0, basis: "100 g", nutrients: carrot.nutrients }],
      });
    },
    true,
  );
  assert.deepEqual(stages, ["vision", "search", "estimate"]);
  assert.equal(result.items[0].nutrients.Fat, 0);
  assert.equal(result.items[0].nutrients.Calories, 41);
  assert.equal(result.items[0].nutrients.Iron, undefined);
  assert.deepEqual(result.items[0].sources, []);
});

test("published calories win and photo-only macros keep their provenance", async () => {
  const stages = [
    mock({ foods: [carrot] }),
    {
      candidates: [
        {
          groundingMetadata: {
            webSearchQueries: ["carrots per 100 g"],
            groundingChunks: [
              {
                web: {
                  uri: "https://example.org/reference",
                  title: "Fixture reference",
                },
              },
            ],
            groundingSupports: [
              {
                segment: { text: "Carrots per 100 g: 40 calories." },
                groundingChunkIndices: [0],
              },
            ],
          },
        },
      ],
    } as GenerateContentResponse,
    mock({
      rows: [
        {
          food: 0,
          basis: "100 g",
          grams: 100,
          packageServings: null,
          nutrients: [{ key: "Calories", value: 40, evidence: 0 }],
        },
      ],
    }),
  ];
  const {
    items: [item],
  } = await analyze(Buffer.alloc(1), async () => stages.shift()!, true);
  assert.equal(item.origin, "Published reference");
  assert.equal(item.nutrients.Calories, 40);
  assert.equal(item.nutrients.Carbohydrates, 9.6);
  assert.deepEqual(item.estimatedKeys, ["Protein", "Carbohydrates", "Fat"]);
  assert.equal(item.portion, 1.8);
});
