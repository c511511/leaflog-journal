import { z } from "zod";

export const units = {
  Calories: "kcal",
  Protein: "g",
  Carbohydrates: "g",
  Fat: "g",
  "Saturated fat": "g",
  Fiber: "g",
  Sugar: "g",
  Sodium: "mg",
  Calcium: "mg",
  Iron: "mg",
  Potassium: "mg",
  Magnesium: "mg",
  Zinc: "mg",
  Phosphorus: "mg",
  Selenium: "µg",
  Iodine: "µg",
  "Vitamin A": "µg",
  "Vitamin C": "mg",
  "Vitamin D": "µg",
  "Vitamin E": "mg",
  "Vitamin K": "µg",
  "Vitamin B12": "µg",
  Folate: "µg",
  Thiamin: "mg",
  Riboflavin: "mg",
  Niacin: "mg",
  "Vitamin B6": "mg",
} as const;
export type Nutrient = keyof typeof units;
export const keys = Object.keys(units) as Nutrient[];
export const macros = ["Calories", "Protein", "Carbohydrates", "Fat"] as const;
export const amount = z.number().min(0).max(1000000);
export const valuesSchema = z.partialRecord(
  z.enum(keys as [Nutrient, ...Nutrient[]]),
  amount,
);
const label = z.string().trim().min(1).max(240);
export const itemSchema = z.object({
  name: label,
  basis: label,
  grams: z.number().positive().max(100000).nullable(),
  packageServings: z.number().positive().max(10000).nullable(),
  packageSize: z.string().max(120),
  portion: z.number().positive().max(10000),
  nutrients: valuesSchema,
  estimatedKeys: z.array(z.enum(keys)).optional(),
  photoPortion: z.string().max(220).optional(),
  origin: z.enum([
    "Published reference",
    "Visible label · unverified",
    "Unverified estimate",
    "Entered by you",
    "Unavailable",
  ]),
  sources: z
    .array(z.object({ title: label, url: z.url({ protocol: /^https$/ }) }))
    .max(16),
  note: z.string().max(500),
});
export type Item = z.infer<typeof itemSchema>;
export const mealSchema = z.object({
  id: z.uuid(),
  date: z.iso.date(),
  time: z.iso.time(),
  name: label,
  items: z.array(itemSchema).min(1).max(24),
});
export type Meal = z.infer<typeof mealSchema>;
export function sum(items: Item[], key: Nutrient) {
  const known = items.filter((i) => i.nutrients[key] !== undefined);
  return {
    value: known.length
      ? known.reduce((n, i) => n + i.nutrients[key]! * i.portion, 0)
      : null,
    partial: known.length > 0 && known.length < items.length,
  };
}
export function portions(value: number, mode: string, item: Item) {
  if (mode === "grams") return item.grams ? value / item.grams : NaN;
  if (mode === "package")
    return item.packageServings ? value * item.packageServings : NaN;
  return value;
}
export function blank(): Item {
  return {
    name: "Food item",
    basis: "1 serving",
    grams: null,
    packageServings: null,
    packageSize: "",
    portion: 1,
    nutrients: {},
    origin: "Entered by you",
    sources: [],
    note: "",
  };
}
export function localDay(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
