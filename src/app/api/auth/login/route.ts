import { NextResponse } from "next/server";
import { loginSchema, type AuthResponse } from "@/lib/contracts";
import { setSessionCookie } from "@/server/auth";
import { toUserDTO } from "@/server/dto";
import { clientIp, handler, parseBody } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { login } from "@/server/services/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = handler(async (req) => {
  const input = await parseBody(req, loginSchema);
  const ip = clientIp(req);
  const msg = "Too many login attempts. Wait a few minutes and try again.";
  await rateLimit(`login-ip:${ip}`, 100, 600, msg);
  await rateLimit(`login:${ip}:${input.username}`, 10, 600, msg);
  const user = await login(input);
  const res = NextResponse.json<AuthResponse>({ user: toUserDTO(user) });
  await setSessionCookie(res, user._id.toHexString());
  return res;
});
