import { scan } from "../../../lib/analysis";
import {
  authorized,
  bytes,
  failure,
  limit,
  Problem,
  sameSite,
} from "../../../lib/security";
export const maxDuration = 180;
export async function POST(r: Request) {
  try {
    sameSite(r);
    if (!(await authorized(r)))
      throw new Problem(401, "Sign in to scan a meal.");
    if (r.headers.get("content-type") !== "image/jpeg")
      throw new Problem(415, "Select a JPEG-compatible photo.");
    const photo = await bytes(r, 3 * 1024 * 1024);
    if (
      photo.length < 4 ||
      photo[0] !== 255 ||
      photo[1] !== 216 ||
      photo[2] !== 255 ||
      photo.at(-2) !== 255 ||
      photo.at(-1) !== 217
    )
      throw new Problem(400, "Invalid JPEG image.");
    await limit("scan", 6, 86400);
    return Response.json(await scan(photo), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return failure(e);
  }
}
