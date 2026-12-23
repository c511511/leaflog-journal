// Opt-in production verification. No food photo, secret, session or response body is logged.
import assert from "node:assert/strict";
import sharp from "sharp";
import { POST as signIn } from "../app/api/session/route";
import { POST as scan } from "../app/api/scan/route";
import { itemSchema } from "../lib/food";

async function run() {
  if (process.env.GEMINI_FREE_PROJECT_CONFIRMED !== "true")
    throw Error("Free project confirmation missing");
  if (!process.env.APP_PASSWORD) throw Error("Personal password missing");
  const origin = "https://leaflog-journal.vercel.app";
  const login = await signIn(
    new Request(origin + "/api/session", {
      method: "POST",
      headers: { origin },
      body: process.env.APP_PASSWORD,
    }),
  );
  assert.equal(login.status, 200, "Owner sign-in failed");
  const cookie = login.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie, "Session cookie missing");
  if (process.env.LEAFLOG_PRODUCT_TEST === "lookup") {
    const { POST: product } = await import("../app/api/product/route");
    const { exactProduct } = await import("../lib/usda");
    const { candidateSchema, labelSchema } = await import("../lib/label");
    async function lookup(payload: unknown) {
      const r = await product(
        new Request(origin + "/api/product", {
          method: "POST",
          headers: { origin, cookie: cookie! },
          body: JSON.stringify(payload),
        }),
      );
      assert.equal(r.status, 200, "Authenticated USDA lookup failed");
      return r.json();
    }
    const identity = {
      brand: "Health-Ade",
      product: "Pink Lady Apple Kombucha",
      barcode: "",
    };
    const found = await lookup({
      query: identity.brand + " " + identity.product,
    });
    const candidates = candidateSchema.array().parse(found.matches);
    const chosen = exactProduct(candidates, identity, "16 fl oz (473 mL)");
    assert.equal(chosen?.id, 1915258);
    const returned = labelSchema.parse(
      (await lookup({ id: chosen!.id })).label,
    );
    assert.ok(
      returned.nutrients.Calories! > 0 && returned.nutrients.Sugar! > 0,
    );
    console.log(
      "Authenticated kombucha label lookup:",
      returned.nutrients.Calories,
      "kcal and",
      returned.nutrients.Sugar,
      "g sugar per",
      returned.basis,
    );
    return;
  }
  const kombucha = process.env.LEAFLOG_PRODUCT_TEST === "1";
  const lines = kombucha
    ? ["HEALTH-ADE", "Pink Lady Apple Kombucha", "16 FL OZ (473 mL)"]
    : [
        "QUAKER",
        "Old Fashioned Oats",
        "100% whole grain rolled oats",
        "Net weight 18 oz (510 g)",
        "Nutrition Facts",
        "Serving size 1/2 cup dry (40 g)",
        "About 13 servings per container",
        "Calories 150   Total fat 3 g",
        "Carbohydrate 27 g   Protein 5 g",
        "Dietary fiber 4 g   Total sugars 1 g",
        "Sodium 0 mg   Saturated fat 0.5 g",
      ];
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="850" height="660"><rect width="100%" height="100%" fill="white"/>' +
    lines
      .map(
        (line, i) =>
          '<text x="35" y="' +
          (54 + i * 54) +
          '" font-family="sans-serif" font-size="32">' +
          line +
          "</text>",
      )
      .join("") +
    "</svg>";
  const jpeg = await sharp(Buffer.from(svg)).jpeg().toBuffer();
  const response = await scan(
    new Request(origin + "/api/scan", {
      method: "POST",
      headers: { origin, cookie, "Content-Type": "image/jpeg" },
      body: new Uint8Array(jpeg),
    }),
  );
  const result = await response.json();
  assert.equal(
    response.status,
    200,
    "Authenticated scan failed (HTTP " + response.status + "): " + result.error,
  );
  const { items } = result;
  const parsed = itemSchema.array().min(1).parse(items);
  if (kombucha) {
    const drink = parsed.find((i) => /kombucha/i.test(i.name));
    assert.ok(drink, "Expected a recognized kombucha");
    if (
      drink.origin === "Published reference" &&
      drink.nutrients.Calories !== undefined &&
      drink.nutrients.Sugar !== undefined
    ) {
      console.log(
        "Kombucha front-only test: published values",
        drink.nutrients.Calories,
        "kcal and",
        drink.nutrients.Sugar,
        "g sugar per",
        drink.basis,
      );
      return;
    }
    const choices = result.matches?.[drink.name] || [];
    const option = choices.find(
      (p: { barcode: string }) => p.barcode === "851861006126",
    );
    assert.ok(
      option,
      "Expected an exact label or a matching selectable USDA record",
    );
    const { POST: select } = await import("../app/api/product/route");
    const selected = await select(
      new Request(origin + "/api/product", {
        method: "POST",
        headers: { origin, cookie },
        body: JSON.stringify({ id: option.id }),
      }),
    );
    assert.equal(selected.status, 200);
    const { label } = await selected.json();
    assert.ok(label.nutrients.Calories > 0 && label.nutrients.Sugar > 0);
    console.log(
      "Kombucha front-only test: matching label offered, selection returned",
      label.nutrients.Calories,
      "kcal and",
      label.nutrients.Sugar,
      "g sugar per",
      label.basis,
    );
    return;
  }
  assert.ok(
    parsed.some((i) => /oat/i.test(i.name)),
    "Expected oats recognition",
  );
  const links = parsed.flatMap((i) => i.sources);
  console.log(
    "Live check: authenticated JPEG recognized as oats. Grounded source count:",
    links.length,
  );
  if (!links.length)
    console.log(
      "Live search did not produce a supported reference; unverified fallback exercised.",
    );
}
run().catch((e) => {
  console.error("Live check:", e instanceof Error ? e.message : "failed");
  process.exitCode = 1;
});
