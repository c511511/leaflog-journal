import { z } from "zod";
import { type Candidate, labelSchema, type ProductLabel } from "./label";
import type { Nutrient } from "./food";
const record = z.object({
  fdcId: z.number().int().positive(),
  description: z.string(),
  brandName: z.string().nullish(),
  brandOwner: z.string().nullish(),
  gtinUpc: z.string().nullish(),
  packageWeight: z.string().nullish(),
});
function candidate(f: z.infer<typeof record>): Candidate {
  return {
    id: f.fdcId,
    name: f.description,
    brand: f.brandName || f.brandOwner || "",
    size: f.packageWeight || "",
    barcode: f.gtinUpc || "",
  };
}
async function get(path: string, params: Record<string, string> = {}) {
  const url = new URL("https://api.nal.usda.gov/fdc/v1/" + path);
  for (const [k, v] of Object.entries({
    ...params,
    api_key: process.env.FDC_API_KEY || "DEMO_KEY",
  }))
    url.searchParams.set(k, v);
  const r = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    next: { revalidate: 86400 },
  });
  if (!r.ok) throw Error("USDA lookup unavailable");
  return r.json();
}
function words(s: string): string[] {
  return (
    s
      .toLowerCase()
      .replace(/['’]/g, "")
      .match(/[a-z0-9]+/g) || []
  );
}
function contains(text: string, query: string) {
  const tokens = new Set(words(text));
  return words(query).length > 0 && words(query).every((w) => tokens.has(w));
}
export async function searchProducts(query: string) {
  const result = z
    .object({ foods: z.array(record) })
    .parse(
      await get("foods/search", { query, dataType: "Branded", pageSize: "40" }),
    );
  const terms = words(query);
  const rank = (p: Candidate) =>
    terms.filter((w) => words(p.brand + " " + p.name).includes(w)).length;
  return result.foods
    .map(candidate)
    .filter((p) => rank(p) > 0 || barcodeEqual(query, p.barcode))
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 12);
}
function barcodeEqual(a: string, b: string) {
  return (
    /^\d{8,14}$/.test(a) &&
    /^\d{8,14}$/.test(b) &&
    a.padStart(14, "0") === b.padStart(14, "0")
  );
}
function measures(s: string) {
  return [
    ...s
      .toLowerCase()
      .matchAll(
        /(\d+(?:\.\d+)?)\s*(fl\.?\s*oz|floz|ml|mlt|l\b|g\b|kg\b|oz\b)/g,
      ),
  ].map((m) => {
    const u = m[2].replace(/[.\s]/g, "");
    return {
      dimension: ["floz", "l", "ml", "mlt"].includes(u) ? "volume" : "mass",
      value:
        Number(m[1]) *
        ({ floz: 29.5735295625, l: 1000, kg: 1000, oz: 28.349523125 }[u] ?? 1),
    };
  });
}
function sameSize(a: string, b: string) {
  return measures(a).some((x) =>
    measures(b).some(
      (y) =>
        x.dimension === y.dimension &&
        Math.abs(x.value - y.value) <= 0.005 * Math.max(x.value, y.value),
    ),
  );
}
export function exactProduct(
  options: Candidate[],
  identity: { brand: string; product: string; barcode: string },
  size: string,
) {
  const byCode = options.filter((p) =>
    barcodeEqual(identity.barcode, p.barcode),
  );
  if (/^\d{8,14}$/.test(identity.barcode)) return byCode[0];
  const matches = options.filter(
    (p) =>
      contains(p.brand, identity.brand) &&
      contains(p.name + " " + p.brand, identity.product) &&
      sameSize(size, p.size),
  );
  // Require the whole product description to match, avoiding extra variants such as "zero sugar".
  const exact = matches.filter((p) => {
    const description = /\bkombucha\b/i.test(p.name)
      ? p.name.replace(/\bbubbly probiotic tea\b/gi, "")
      : p.name;
    return contains(identity.product + " " + identity.brand, description);
  });
  return exact.length === 1 ? exact[0] : undefined;
}
const labelKeys: Record<string, Nutrient> = {
  calories: "Calories",
  fat: "Fat",
  saturatedFat: "Saturated fat",
  carbohydrates: "Carbohydrates",
  fiber: "Fiber",
  sugars: "Sugar",
  protein: "Protein",
  sodium: "Sodium",
  calcium: "Calcium",
  iron: "Iron",
  potassium: "Potassium",
  vitaminD: "Vitamin D",
};
export function parseLabel(raw: unknown): ProductLabel {
  const f = record
    .extend({
      servingSize: z.number().positive(),
      servingSizeUnit: z.string(),
      householdServingFullText: z.string().nullish(),
      labelNutrients: z.record(
        z.string(),
        z.object({ value: z.number().nonnegative().nullable().optional() }),
      ),
    })
    .parse(raw);
  const unit = (
    { mlt: "mL", ml: "mL", grm: "g", g: "g" } as Record<string, string>
  )[f.servingSizeUnit.toLowerCase()];
  if (!unit) throw Error("No usable serving size");
  const nutrients: Partial<Record<Nutrient, number>> = {};
  for (const [k, n] of Object.entries(labelKeys)) {
    const v = f.labelNutrients[k]?.value;
    if (typeof v === "number") nutrients[n] = v;
  }
  if (
    nutrients.Fat !== undefined &&
    nutrients["Saturated fat"] !== undefined &&
    nutrients["Saturated fat"] > nutrients.Fat + 0.5
  )
    delete nutrients["Saturated fat"];
  if (!Object.keys(nutrients).length) throw Error("No label nutrients");
  const basis = f.servingSize + " " + unit,
    pack = measures(f.packageWeight || "").find(
      (p) => p.dimension === (unit === "g" ? "mass" : "volume"),
    );
  const count = pack ? pack.value / f.servingSize : null;
  // Only derive a package count for a single clearly measured container.
  const packageServings =
    count &&
    count >= 0.1 &&
    count <= 10000 &&
    !/[×x*]|pack|case/i.test(f.packageWeight || "")
      ? Number(count.toFixed(3))
      : null;
  return labelSchema.parse({
    product: candidate(f),
    basis,
    grams: unit === "g" ? f.servingSize : null,
    packageServings,
    nutrients,
  });
}
export async function getLabel(id: number) {
  return parseLabel(await get("food/" + id));
}
