import { z } from "zod";
import {
  sameSite,
  authorized,
  limit,
  bytes,
  Problem,
  failure,
} from "../../../lib/security";
import { searchProducts, getLabel } from "../../../lib/usda";
const request = z.union([
  z.object({ query: z.string().trim().min(2).max(240) }),
  z.object({ id: z.number().int().positive().max(100000000) }),
]);
export async function POST(r: Request) {
  try {
    sameSite(r);
    if (!(await authorized(r)))
      throw new Problem(401, "Sign in to look up a product label.");
    const data = await bytes(r, 2048);
    let input;
    try {
      input = request.parse(JSON.parse(data.toString()));
    } catch {
      throw new Problem(400, "Enter a product name or barcode.");
    }
    await limit("product", 24, 3600);
    try {
      return Response.json(
        "id" in input
          ? { label: await getLabel(input.id) }
          : { matches: await searchProducts(input.query) },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      throw new Problem(
        503,
        "No usable USDA label was available for this request. Try another record or photograph the Nutrition Facts panel.",
      );
    }
  } catch (e) {
    return failure(e);
  }
}
