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
  const lines = [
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
