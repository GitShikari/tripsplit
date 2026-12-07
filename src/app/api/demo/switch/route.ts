import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import type { AuthResponse } from "@/lib/contracts";
import { requireUser, setSessionCookie } from "@/server/auth";
import { toUserDTO } from "@/server/dto";
import { ApiError } from "@/server/errors";
import { handler, parseBody } from "@/server/http";
import { resolveDemoSwitch } from "@/server/services/demo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const switchSchema = z.object({ userId: z.string().min(1).max(64) });

export const POST = handler(async (req) => {
  const user = await requireUser(req);
  const { userId } = await parseBody(req, switchSchema);
  if (!/^[a-f0-9]{24}$/i.test(userId)) {
    throw new ApiError("FORBIDDEN", "You can only switch between people in your own demo trip.");
  }
  const target = await resolveDemoSwitch(user, new ObjectId(userId));
  const res = NextResponse.json<AuthResponse>({ user: toUserDTO(target) });
  await setSessionCookie(res, target._id.toHexString());
  return res;
});
