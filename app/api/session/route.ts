import { NextResponse } from "next/server";
import {
  authorized,
  bytes,
  failure,
  limitLoginAttempts,
  matches,
  Problem,
  sameSite,
  token,
} from "../../../lib/security";
export async function GET(r: Request) {
  try {
    return Response.json(
      { signedIn: await authorized(r) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
function session(value: string, age: number) {
  const res = NextResponse.json({ ok: true });
  res.cookies.set("leaflog", value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: age,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
export async function POST(r: Request) {
  try {
    sameSite(r);
    const password = (await bytes(r, 1024)).toString();
    await limitLoginAttempts();
    if (!matches(password)) throw new Problem(401, "Incorrect password.");
    return session(await token(), 86400);
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(r: Request) {
  try {
    sameSite(r);
    return session("", 0);
  } catch (e) {
    return failure(e);
  }
}
