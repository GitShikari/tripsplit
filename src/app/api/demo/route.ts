import { NextResponse } from "next/server";
import { setSessionCookie } from "@/server/auth";
import { clientIp, handler } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { createDemoSandbox } from "@/server/services/demo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Creates a private sandbox (four demo users + the sample trip) and signs the visitor in as Aman. */
export const POST = handler(async (req) => {
  await rateLimit(`demo:${clientIp(req)}`, 15, 600, "Too many demo trips from this network. Try again in a few minutes.");
  const { trip, users } = await createDemoSandbox();
  const res = NextResponse.json({ tripId: trip._id.toHexString() }, { status: 201 });
  await setSessionCookie(res, users.aman._id.toHexString());
  return res;
});
