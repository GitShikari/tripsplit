import { NextResponse } from "next/server";
import { signupSchema, type AuthResponse } from "@/lib/contracts";
import { setSessionCookie } from "@/server/auth";
import { toUserDTO } from "@/server/dto";
import { clientIp, handler, parseBody } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { signup } from "@/server/services/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = handler(async (req) => {
  await rateLimit(`signup:${clientIp(req)}`, 20, 600, "Too many sign-ups from this network. Try again in a few minutes.");
  const input = await parseBody(req, signupSchema);
  const user = await signup(input);
  const res = NextResponse.json<AuthResponse>({ user: toUserDTO(user) }, { status: 201 });
  await setSessionCookie(res, user._id.toHexString());
  return res;
});
