import { z } from "zod";
import { valuesSchema, type Item } from "./food";
export const candidateSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  brand: z.string(),
  size: z.string(),
  barcode: z.string(),
});
export type Candidate = z.infer<typeof candidateSchema>;
export const labelSchema = z.object({
  basis: z.string().min(1).max(240),
  grams: z.number().positive().nullable(),
  packageServings: z.number().positive().max(10000).nullable(),
  nutrients: valuesSchema,
  product: candidateSchema,
});
export type ProductLabel = z.infer<typeof labelSchema>;
export function applyLabel(item: Item, label: ProductLabel): Item {
  const p = label.product;
  return {
    ...item,
    estimatedKeys: undefined,
    photoPortion: undefined,
    basis: label.basis,
    grams: label.grams,
    packageServings: label.packageServings,
    packageSize: p.size || item.packageSize,
    portion: 1,
    nutrients: label.nutrients,
    origin: "Published reference",
    sources: [
      {
        title: "USDA FoodData Central · " + p.name.slice(0, 190),
        url: "https://fdc.nal.usda.gov/food-details/" + p.id + "/nutrients",
      },
    ],
    note:
      "USDA branded label: " +
      [p.brand, p.name].join(" ").slice(0, 260) +
      ". Quantity set to one reference serving. Confirm how much you had.",
  };
}
