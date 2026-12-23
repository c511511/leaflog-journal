import { SignJWT, jwtVerify } from "jose";
import { createHash, timingSafeEqual } from "node:crypto";
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function failure(e: unknown) {
  const p =
    e instanceof Problem
      ? e
      : new Problem(
          503,
          "Service unavailable. Check the server configuration and try again.",
        );
  return Response.json(
    { error: p.message },
    { status: p.status, headers: { "Cache-Control": "no-store" } },
  );
}
export function sameSite(r: Request) {
  if (r.headers.get("origin") !== new URL(r.url).origin)
    throw new Problem(403, "Request origin rejected.");
}
function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32)
    throw new Problem(503, "Set the server session secret first.");
  return new TextEncoder().encode(s);
}
export function matches(p: string) {
  const expected = process.env.APP_PASSWORD;
  if (!expected || expected.length < 16)
    throw new Problem(503, "Set the personal password first.");
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(p), digest(expected));
}
export function token() {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("owner")
    .setAudience("leaflog")
    .setIssuedAt()
    .setExpirationTime("1d")
    .sign(secret());
}
export async function authorized(r: Request) {
  const cookie = r.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)leaflog=([^;]+)/)?.[1];
  if (!cookie) return false;
  const key = secret();
  try {
    await jwtVerify(cookie, key, {
      algorithms: ["HS256"],
      audience: "leaflog",
      subject: "owner",
    });
    return true;
  } catch {
    return false;
  }
}
export async function bytes(r: Request, max: number) {
  const fail = () =>
    new Problem(413, "File or request exceeds the upload limit.");
  if (Number(r.headers.get("content-length")) > max) throw fail();
  const stream = r.body?.getReader();
  if (!stream) throw new Problem(400, "Empty request.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const part = await stream.read();
    if (part.done) break;
    length += part.value.length;
    if (length > max) {
      await stream.cancel();
      throw fail();
    }
    chunks.push(part.value);
  }
  return Buffer.concat(chunks);
}
// One atomic increment and expiration per bucket across all serverless instances.
export async function limit(
  bucket: "login" | "scan" | "week" | "product",
  maximum: number,
  seconds: number,
) {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL,
    token =
      process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url?.startsWith("https://") || !token)
    throw new Problem(
      503,
      "Configure the free quota store before signing in or scanning.",
    );
  const script =
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n";
  const res = await fetch(url, {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(["EVAL", script, 1, "leaflog:v1:" + bucket, seconds]),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok)
    throw new Problem(503, "Usage limits are temporarily unavailable.");
  const { result } = await res.json();
  if (!Number.isInteger(result) || result < 1)
    throw new Problem(503, "Usage limits are temporarily unavailable.");
  if (result > maximum)
    throw new Problem(
      429,
      bucket === "scan"
        ? "Six scans used. Try again after the 24-hour window resets."
        : bucket === "week"
          ? "Three weekly reviews used. Try again after the 24-hour window resets."
          : bucket === "product"
            ? "Product lookup limit reached. Try again in an hour."
            : "Sign-in limit reached. Try again in 15 minutes.",
    );
}
