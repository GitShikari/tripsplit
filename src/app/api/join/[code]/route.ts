import type { JoinPreviewResponse, JoinResponse } from "@/lib/contracts";
import { getOptionalUser, requireUser } from "@/server/auth";
import { clientIp, handler } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { joinPreview, joinTrip } from "@/server/services/trips";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type P = { code: string };

/** Public: anyone with the link sees the trip name and who's going (rate-limited against code guessing). */
export const GET = handler<P>(async (req, { params }): Promise<JoinPreviewResponse> => {
  await rateLimit(`join-preview:${clientIp(req)}`, 60, 60);
  const user = await getOptionalUser(req);
  return joinPreview(params.code, user);
});

export const POST = handler<P>(async (req, { params }): Promise<JoinResponse> => {
  const user = await requireUser(req);
  await rateLimit(`join:${user._id.toHexString()}`, 30, 60);
  return joinTrip(params.code, user);
});
