import type { ActivityListResponse } from "@/lib/contracts";
import { requireTripMember } from "@/server/guards";
import { handler } from "@/server/http";
import { listActivity } from "@/server/services/activity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = handler<{ id: string }>(async (req, { params }): Promise<ActivityListResponse> => {
  const ctx = await requireTripMember(req, params.id);
  const raw = Number(req.nextUrl.searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(raw) ? Math.min(200, Math.max(1, Math.floor(raw))) : 50;
  return { activity: await listActivity(ctx, limit) };
});
